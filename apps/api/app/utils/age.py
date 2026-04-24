from datetime import datetime


def age_in_months(birth_date: str) -> int:
    if not birth_date:
        return 0
    b = datetime.fromisoformat(birth_date)
    n = datetime.now()
    return max(0, (n.year - b.year) * 12 + (n.month - b.month))
