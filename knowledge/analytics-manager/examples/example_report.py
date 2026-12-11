# Example: engagement rate by reach (run: python example_report.py)
posts = [
    {"post": "Whisk reel", "reach": 1200, "likes": 90, "comments": 12, "saves": 40, "shares": 18},
    {"post": "Menu card", "reach": 600, "likes": 35, "comments": 4, "saves": 22, "shares": 3},
]
for p in posts:
    eng = p["likes"] + p["comments"] + p["saves"] + p["shares"]
    print(f'{p["post"]}: {eng / p["reach"] * 100:.1f}% engagement, {p["saves"] / p["reach"] * 100:.1f}% saves')
