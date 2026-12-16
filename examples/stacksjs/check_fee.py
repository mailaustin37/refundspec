from refundspec import analyse

rows = [
    ("A", True,  True,  "valid"),
    ("B", True,  False, "valid"),
    ("C", False, False, "valid"),
    ("D", False, True,  "conflict"),
]
reverse = "reverse_transfer"
fee = "refund_application_fee"
sample = {
    "version": 1,
    "kind": "cases",
    "observe": ["charge", "amount"],
    "candidates": [reverse, fee],
    "cases": [
        {"id": name, "outcome": label,
         "facts": {"charge": "ch_example", "amount": 2500,
                   reverse: rev, fee: give_back}}
        for name, rev, give_back, label in rows
    ],
}

for fields in ([reverse], [fee], [reverse, fee]):
    result = analyse(sample, add=fields)
    pairs = [(a["id"], b["id"]) for a, b in result["witnesses"]]
    print(result["result"], pairs, result["minimum_additions"])
