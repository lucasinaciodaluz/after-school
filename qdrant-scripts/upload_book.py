"""
Upload PDF books to Qdrant Cloud with hybrid search (dense + sparse).

Reads all settings from config.yaml.

Usage:
    export OPENAI_API_KEY="sk-..."
    python3.11 upload_book.py
"""

import os
import re
import sys

import fitz  # PyMuPDF
import yaml
from openai import OpenAI
from fastembed import SparseTextEmbedding
from qdrant_client import QdrantClient, models

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REFERENCE_DOCS_DIR = os.path.join(SCRIPT_DIR, "..", "reference_docs")


def load_config() -> dict:
    config_path = os.path.join(SCRIPT_DIR, "config.yaml")
    with open(config_path) as f:
        return yaml.safe_load(f)


# ── PDF extraction ────────────────────────────────────────────────────────────
def extract_text_from_pdf(path: str) -> list[dict]:
    doc = fitz.open(path)
    pages = []
    for i, page in enumerate(doc):
        text = page.get_text("text").strip()
        if text:
            pages.append({"page": i + 1, "text": text})
    doc.close()
    print(f"  Extracted {len(pages)} pages with text")
    return pages


# ── Chapter detection ─────────────────────────────────────────────────────────
CHAPTER_PATTERN = re.compile(
    r"(?i)^(?:cap[ií]tulo|parte|se[çc][aã]o|chapter)\s*[\d\w]+",
    re.MULTILINE,
)


def detect_chapter(text: str, current_chapter: str) -> str:
    match = CHAPTER_PATTERN.search(text[:200])
    if match:
        return match.group(0).strip()
    return current_chapter


# ── Chunking ──────────────────────────────────────────────────────────────────
def chunk_pages(pages: list[dict], cfg: dict) -> list[dict]:
    chunk_size = cfg["chunking"]["chunk_size"]
    overlap = cfg["chunking"]["chunk_overlap"]
    min_len = cfg["chunking"]["min_chunk_length"]

    chunks = []
    current_chapter = "Introdução"
    for page_data in pages:
        text = page_data["text"]
        page_num = page_data["page"]
        current_chapter = detect_chapter(text, current_chapter)
        start = 0
        while start < len(text):
            end = start + chunk_size
            chunk_text = text[start:end].strip()
            if len(chunk_text) > min_len:
                chunks.append({
                    "text": chunk_text,
                    "page": page_num,
                    "chapter": current_chapter,
                })
            start += chunk_size - overlap
    print(f"  Created {len(chunks)} chunks (size={chunk_size}, overlap={overlap})")
    return chunks


# ── Embeddings ────────────────────────────────────────────────────────────────
def get_openai_embeddings(client: OpenAI, texts: list[str], cfg: dict) -> list[list[float]]:
    model = cfg["embeddings"]["dense"]["model"]
    batch_size = cfg["embeddings"]["dense"]["batch_size"]
    all_embeddings = []
    for i in range(0, len(texts), batch_size):
        batch = texts[i : i + batch_size]
        response = client.embeddings.create(model=model, input=batch)
        all_embeddings.extend([item.embedding for item in response.data])
        print(f"    Dense: {len(all_embeddings)}/{len(texts)}")
    return all_embeddings


def get_sparse_embeddings(model: SparseTextEmbedding, texts: list[str]):
    results = list(model.embed(texts))
    print(f"    Sparse: {len(results)} generated")
    return results


# ── Main ──────────────────────────────────────────────────────────────────────
def main():
    cfg = load_config()

    openai_api_key = os.environ.get("OPENAI_API_KEY")
    if not openai_api_key:
        print("ERROR: Set OPENAI_API_KEY environment variable")
        sys.exit(1)

    # Init clients
    print("Initializing clients...")
    openai_client = OpenAI(api_key=openai_api_key)
    qdrant = QdrantClient(url=cfg["qdrant"]["url"], api_key=cfg["qdrant"]["api_key"])
    bm25 = SparseTextEmbedding(
        model_name=cfg["embeddings"]["sparse"]["model"],
        language=cfg["embeddings"]["sparse"]["language"],
    )

    # Create collection
    collection = cfg["qdrant"]["collection"]
    dimensions = cfg["embeddings"]["dense"]["dimensions"]

    if not qdrant.collection_exists(collection):
        print(f"Creating collection '{collection}'...")
        qdrant.create_collection(
            collection_name=collection,
            vectors_config={
                "dense": models.VectorParams(
                    size=dimensions,
                    distance=models.Distance.COSINE,
                ),
            },
            sparse_vectors_config={
                "sparse": models.SparseVectorParams(
                    modifier=models.Modifier.IDF,
                ),
            },
        )
        print("  Collection created with dense + sparse vectors")
    else:
        print(f"Collection '{collection}' already exists, appending...")

    # Get current point count to offset IDs
    info = qdrant.get_collection(collection)
    id_offset = info.points_count or 0

    # Process each book
    upload_batch_size = cfg["chunking"]["upload_batch_size"]

    for book in cfg["books"]:
        pdf_path = os.path.join(REFERENCE_DOCS_DIR, book["file"])
        print(f"\n{'='*60}")
        print(f"Processing: {book['title']}")
        print(f"  File: {book['file']}")

        pages = extract_text_from_pdf(pdf_path)
        chunks = chunk_pages(pages, cfg)
        texts = [c["text"] for c in chunks]

        print("  Generating embeddings...")
        dense_vectors = get_openai_embeddings(openai_client, texts, cfg)
        sparse_vectors = get_sparse_embeddings(bm25, texts)

        total = len(chunks)
        print(f"  Uploading {total} points...")
        for i in range(0, total, upload_batch_size):
            batch_chunks = chunks[i : i + upload_batch_size]
            batch_dense = dense_vectors[i : i + upload_batch_size]
            batch_sparse = sparse_vectors[i : i + upload_batch_size]

            points = []
            for j, (chunk, dense, sparse) in enumerate(
                zip(batch_chunks, batch_dense, batch_sparse)
            ):
                point_id = id_offset + i + j
                # Neighbor chunk IDs for recursive retrieval
                prev_id = point_id - 1 if (i + j) > 0 else None
                next_id = point_id + 1 if (i + j) < total - 1 else None

                points.append(
                    models.PointStruct(
                        id=point_id,
                        vector={
                            "dense": dense,
                            "sparse": models.SparseVector(
                                indices=sparse.indices.tolist(),
                                values=sparse.values.tolist(),
                            ),
                        },
                        payload={
                            "text": chunk["text"],
                            "page": chunk["page"],
                            "chapter": chunk["chapter"],
                            "book_title": book["title"],
                            "book_author": book["author"],
                            "subject": book["subject"],
                            "source_file": book["file"],
                            "prev_chunk_id": prev_id,
                            "next_chunk_id": next_id,
                        },
                    )
                )

            qdrant.upsert(collection_name=collection, points=points)
            print(f"    Batch {i // upload_batch_size + 1}: points {id_offset + i}–{id_offset + i + len(points) - 1}")

        id_offset += total

    # Summary
    info = qdrant.get_collection(collection)
    print(f"\nDone! Collection '{collection}' has {info.points_count} points")


if __name__ == "__main__":
    main()
