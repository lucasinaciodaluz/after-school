declare module "html2pdf.js" {
  interface Html2PdfOptions {
    margin?: number | number[];
    filename?: string;
    image?: { type?: string; quality?: number };
    html2canvas?: Record<string, unknown>;
    jsPDF?: Record<string, unknown>;
  }
  interface Html2PdfInstance {
    set(opts: Html2PdfOptions): Html2PdfInstance;
    from(src: HTMLElement | string): Html2PdfInstance;
    save(): Promise<void>;
    outputPdf(type: "blob"): Promise<Blob>;
    outputPdf(type: "datauristring"): Promise<string>;
    outputPdf(): Promise<Blob>;
    toPdf(): Html2PdfInstance;
    get<T = unknown>(key: string): Promise<T>;
  }
  function html2pdf(): Html2PdfInstance;
  export default html2pdf;
}
