"""Gate 1 smoke run of the bookstore API on the dev server, against the sample DB.

Seeds sample books (all invented) through the staff API, then calls every bookstore route once and checks the status
code. It prints one line per unexpected answer and a total. It never pays: the online checkout stops at the redirect.

Usage: python shop-smoke.py <path to api/.env>
The master password is read from that file and is never printed.
"""
import io
import json
import sys
import time
import urllib.error
import urllib.request
import uuid

from PIL import Image, ImageDraw, ImageFont

BASE = "http://localhost:8092"
results = {"ok": 0, "bad": []}


def env_value(path, key):
    for line in open(path, encoding="utf-8"):
        if line.startswith(key + "="):
            return line.split("=", 1)[1].strip().strip('"')
    raise SystemExit("missing " + key)


def multipart(parts):
    boundary = uuid.uuid4().hex
    out = io.BytesIO()
    for name, filename, ctype, data in parts:
        out.write(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"".encode())
        if filename:
            out.write(f"; filename=\"{filename}\"".encode())
        out.write(f"\r\nContent-Type: {ctype}\r\n\r\n".encode())
        out.write(data)
        out.write(b"\r\n")
    out.write(f"--{boundary}--\r\n".encode())
    return out.getvalue(), "multipart/form-data; boundary=" + boundary


def call(method, path, token=None, body=None, parts=None, expect=(200,), label=None):
    headers = {"X-Client-Type": "mobile"}
    data = None
    if token:
        headers["Authorization"] = "Bearer " + token
    if parts is not None:
        data, headers["Content-Type"] = multipart(parts)
    elif body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            status, raw, ctype = response.status, response.read(), response.headers.get("Content-Type", "")
    except urllib.error.HTTPError as error:
        status, raw, ctype = error.code, error.read(), error.headers.get("Content-Type", "")
    value = json.loads(raw) if "json" in ctype and raw else raw
    if status in expect:
        results["ok"] += 1
    else:
        detail = value if isinstance(value, dict) else str(raw[:200])
        results["bad"].append(f"{label or method + ' ' + path}: {status} (wanted {expect}) {json.dumps(detail, default=str)[:300]}")
        return None
    return value if value != b"" else {}


def login(identifier, password):
    answer = call("POST", "/api/v1/auth/login", body={"identifier": identifier, "password": password})
    if not answer:
        raise SystemExit("login failed for a sample account: " + results["bad"][-1])
    return answer["accessToken"]


COLOURS = ["#1f3a5f", "#6b2737", "#1e5945", "#4a3b76", "#7a4a12", "#14505c", "#5b1f4a", "#2f4f2f"]


def font(size):
    for name in ("georgiab.ttf", "arialbd.ttf", "arial.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def cover_png(title, index):
    image = Image.new("RGB", (600, 840), COLOURS[index % len(COLOURS)])
    draw = ImageDraw.Draw(image)
    draw.rectangle([28, 28, 572, 812], outline="#e8d9a8", width=4)
    words, lines, line = title.split(), [], ""
    for word in words:
        if len(line + " " + word) > 14 and line:
            lines.append(line)
            line = word
        else:
            line = (line + " " + word).strip()
    lines.append(line)
    y = 150
    for text in lines:
        draw.text((60, y), text, font=font(58), fill="#ffffff")
        y += 74
    draw.line([60, y + 20, 240, y + 20], fill="#e8d9a8", width=6)
    draw.text((60, 740), "SAMPLE EDITION", font=font(28), fill="#e8d9a8")
    out = io.BytesIO()
    image.save(out, "PNG")
    return out.getvalue()


def sample_pdf(title):
    pages = []
    for number in (1, 2):
        page = Image.new("RGB", (620, 877), "white")
        draw = ImageDraw.Draw(page)
        draw.text((60, 80), title, font=font(30), fill="#111111")
        draw.text((60, 140), f"Sample page {number}. Invented text for testing.", font=font(20), fill="#333333")
        pages.append(page)
    out = io.BytesIO()
    pages[0].save(out, "PDF", save_all=True, append_images=pages[1:])
    return out.getvalue()


def main():
    env = sys.argv[1]
    master = login("master@example.com", env_value(env, "MASTER_ADMIN_PASSWORD"))
    staff = login("staff1@example.com", "root1234")
    student = login("student1@example.com", "root1234")
    run = int(time.time()) % 100000

    # ---- categories, tags, writers
    def titled(path, en, bn):
        found = call("GET", path, master) or []
        for row in found:
            if row.get("titleEn") == en:
                return row["id"]
        made = call("POST", path, staff, {"titleEn": en, "titleBn": bn}, expect=(200, 201))
        return made["id"]

    categories = [titled("/api/v1/staff/shop/categories", en, bn) for en, bn in [
        ("Civil law", "দেওয়ানি আইন"), ("Criminal law", "ফৌজদারি আইন"),
        ("Bar Council preparation", "বার কাউন্সিল প্রস্তুতি"), ("Judiciary preparation", "জুডিশিয়ারি প্রস্তুতি")]]
    tags = [titled("/api/v1/staff/shop/tags", en, bn) for en, bn in [
        ("Bar Council", "বার কাউন্সিল"), ("BJS", "বিজেএস"), ("LL.B.", "এলএল.বি.")]]
    writers = []
    existing = call("GET", "/api/v1/staff/shop/writers", master)
    existing = existing.get("items", []) if isinstance(existing, dict) else (existing or [])
    for en, bn in [("Sample Writer Karim", "নমুনা লেখক করিম"), ("Sample Writer Nasrin", "নমুনা লেখক নাসরিন"),
                   ("Sample Writer Haque", "নমুনা লেখক হক")]:
        match = [w for w in existing if w.get("nameEn") == en]
        if match:
            writers.append(match[0]["id"])
        else:
            made = call("POST", "/api/v1/staff/shop/writers", staff,
                        {"nameEn": en, "nameBn": bn, "aboutEn": "An invented writer for testing.", "aboutBn": ""},
                        expect=(200, 201))
            writers.append(made["id"])

    # ---- books
    books = [
        ("The Code of Civil Procedure Explained", "BN", 0, 650, 560, True, 40, "দেওয়ানি কার্যবিধি সহজ ভাষায়"),
        ("Specific Relief Act Notes", "BN", 0, 280, None, True, 25, "সুনির্দিষ্ট প্রতিকার আইন"),
        ("Transfer of Property Act", "BOTH", 0, 420, None, False, None, "সম্পত্তি হস্তান্তর আইন"),
        ("Limitation Act Handbook", "BN", 0, 220, None, False, 3, "তামাদি আইন"),
        ("Penal Code Commentary", "BOTH", 1, 720, 640, True, 30, "দণ্ডবিধি ভাষ্য"),
        ("Criminal Procedure Guide", "BN", 1, 560, None, True, 18, "ফৌজদারি কার্যবিধি নির্দেশিকা"),
        ("Evidence Act Made Clear", "BN", 1, 380, None, True, 0, "সাক্ষ্য আইন"),
        ("Bar Council MCQ Practice", "BN", 2, 450, 399, True, 60, "বার কাউন্সিল এমসিকিউ অনুশীলন"),
        ("Bar Council Written Guide", "BN", 2, 520, None, True, 35, "বার কাউন্সিল লিখিত প্রস্তুতি"),
        ("Viva Questions and Answers", "BN", 2, 260, None, False, None, "ভাইভা প্রশ্নোত্তর"),
        ("Judiciary Preliminary Digest", "BOTH", 3, 680, None, True, 22, "জুডিশিয়ারি প্রিলিমিনারি ডাইজেস্ট"),
        ("Judgment Writing Practice", "BN", 3, 340, None, False, 12, "রায় লিখন অনুশীলন"),
        ("Legal English for Law Students", "EN", 3, 300, None, False, None, "Legal English"),
        ("Constitution of Bangladesh Primer", "BOTH", 0, 390, 350, True, 45, "বাংলাদেশের সংবিধান পাঠ"),
    ]
    listing = call("GET", "/api/v1/staff/shop/books?page=0", master) or {}
    known = {row["title"]: row["id"] for row in listing.get("items", [])}
    ids = []
    for index, (title, lang, category, price, sale, own, stock, alias) in enumerate(books):
        if title in known:
            ids.append(known[title])
            continue
        body = {
            "title": title, "subtitle": None, "language": lang, "categoryId": categories[category],
            "writerIds": [writers[index % 3]], "tagIds": [tags[index % 3]],
            "publisher": "Sample Press" if not own else "SYMAM LAW", "edition": "2nd edition", "publishedYear": 2026,
            "updatedUpto": "December 2026", "pages": 240 + index * 16, "isbn": None,
            "description": "<p>An invented sample book for testing the bookstore. It explains the subject chapter by "
                           "chapter with worked examples and short practice questions.</p>",
            "contents": "Introduction\nMain principles\nImportant sections\nPractice questions", "aliases": alias,
            "listPrice": price, "salePrice": sale, "saleStartsAt": None, "saleEndsAt": None,
            "studentPrice": price - 40 if index % 4 == 0 and not sale else None, "weightGrams": 400, "own": own,
            "stockCounted": stock is not None, "stockQty": stock, "manualInStock": stock is None, "lowStockLevel": None,
        }
        book = call("POST", "/api/v1/staff/shop/books", staff, body, expect=(200, 201), label="create " + title)
        if not book:
            continue
        book_id = book["id"]
        ids.append(book_id)
        call("PUT", f"/api/v1/staff/shop/books/{book_id}/cover", staff,
             parts=[("file", "cover.png", "image/png", cover_png(title, index))])
        if index == 0:
            call("POST", f"/api/v1/staff/shop/books/{book_id}/images", staff,
                 parts=[("file", "back.png", "image/png", cover_png("Back cover", 1))])
            call("PUT", f"/api/v1/staff/shop/books/{book_id}/sample", staff,
                 parts=[("file", "sample.pdf", "application/pdf", sample_pdf(title))])
        call("POST", f"/api/v1/staff/shop/books/{book_id}/publish", staff, expect=(403,), label="staff publish refused")
        call("POST", f"/api/v1/staff/shop/books/{book_id}/publish", master)
    if len(ids) < 8:
        report()
        return
    first, second, out_book = ids[0], ids[1], ids[6]

    # ---- staff catalogue
    call("GET", f"/api/v1/staff/shop/books/{first}", staff)
    call("GET", "/api/v1/staff/shop/books?q=code&stock=COUNTED", staff)
    call("GET", "/api/v1/staff/shop/publishers?q=sam", staff)
    call("GET", "/api/v1/staff/shop/books.csv", staff)
    call("GET", f"/api/v1/staff/shop/books/{first}/cover", staff)
    call("GET", f"/api/v1/staff/shop/books/{first}/sample", staff)
    copy = call("POST", f"/api/v1/staff/shop/books/{second}/duplicate", staff, expect=(200, 201))
    if copy:
        call("DELETE", f"/api/v1/staff/shop/books/{copy['id']}", master, expect=(204,))
    call("POST", "/api/v1/staff/shop/books/bulk", staff,
         {"ids": [second], "action": "CATEGORY", "categoryId": categories[0]})
    call("POST", "/api/v1/staff/shop/books/bulk", staff, {"ids": [second], "action": "SALE_PERCENT", "percent": 10},
         expect=(403,))
    call("POST", "/api/v1/staff/shop/books/bulk", master, {"ids": [second], "action": "SALE_PERCENT", "percent": 10})
    call("POST", "/api/v1/staff/shop/books/bulk", master, {"ids": [second], "action": "CLEAR_SALE"})
    csv = ("isbn,title,category,writers,listPrice\n,Imported Sample Draft " + str(run)
           + ",Civil law,Sample Writer Karim,300\n").encode("utf-8-sig")
    csv = csv.replace(b"listPrice", b"list_price")
    preview = call("POST", "/api/v1/staff/shop/books/import/preview", staff,
                   parts=[("file", "books.csv", "text/csv", csv)])
    if preview and preview.get("token") and not preview.get("errors"):
        call("POST", f"/api/v1/staff/shop/books/import/{preview['token']}/commit", staff)
    elif preview:
        results["bad"].append("import preview: " + json.dumps(preview, ensure_ascii=False)[:400])

    # ---- sets, discounts, stock
    sets = call("GET", "/api/v1/staff/shop/sets", staff)
    sets = sets.get("items", []) if isinstance(sets, dict) else (sets or [])
    set_id = next((s["id"] for s in sets if s.get("titleEn") == "Bar Council set"), None)
    if not set_id:
        made = call("POST", "/api/v1/staff/shop/sets", staff, {
            "titleEn": "Bar Council set", "titleBn": "বার কাউন্সিল সেট", "descriptionEn": "Three books together.",
            "descriptionBn": "তিনটি বই একসাথে।", "price": 1050, "bookIds": [ids[7], ids[8], ids[9]]}, expect=(200, 201))
        if made:
            set_id = made["id"]
            call("POST", f"/api/v1/staff/shop/sets/{set_id}/publish", master)
    if set_id:
        call("GET", f"/api/v1/staff/shop/sets/{set_id}", staff)
    discounts = call("GET", "/api/v1/staff/shop/discounts", staff)
    discounts = discounts.get("items", []) if isinstance(discounts, dict) else (discounts or [])
    if not any(d.get("title") == "Criminal law week" for d in discounts):
        campaign = {"title": "Criminal law week", "kind": "PERCENT", "value": 8, "scope": "CATEGORY",
                    "targetId": categories[1], "bookIds": [], "startsAt": None, "endsAt": None, "active": True}
        call("POST", "/api/v1/staff/shop/discounts", staff, campaign, expect=(403,))
        call("POST", "/api/v1/staff/shop/discounts", master, campaign, expect=(200, 201))
    call("POST", "/api/v1/staff/shop/stock/adjust", staff,
         {"bookId": first, "delta": 5, "reason": "RECEIVED", "note": "smoke"})
    call("PUT", f"/api/v1/staff/shop/stock/{ids[2]}/manual", staff, {"inStock": True})
    call("GET", f"/api/v1/staff/shop/stock/moves?bookId={first}", staff)
    call("GET", "/api/v1/staff/shop/stock/low", staff)

    # ---- storefront
    sections = call("GET", "/api/v1/staff/shop/sections", staff) or []
    have = {s.get("titleEn") for s in sections}
    for kind, en, bn, target, chosen in [
            ("MANUAL", "Recommended by our teachers", "শিক্ষকদের পছন্দ", None, [ids[0], ids[4], ids[7], ids[10]]),
            ("NEW", "Newly added", "নতুন যোগ হয়েছে", None, []),
            ("BEST", "Best sellers", "সর্বাধিক বিক্রীত", None, []),
            ("SALE", "On sale", "ছাড়ের বই", None, []),
            ("CATEGORY", "Judiciary preparation", "জুডিশিয়ারি প্রস্তুতি", categories[3], [])]:
        if en not in have:
            call("POST", "/api/v1/staff/shop/sections", master, {
                "kind": kind, "titleEn": en, "titleBn": bn, "targetId": target, "bookIds": chosen, "maxItems": 10,
                "visible": True, "startsAt": None, "endsAt": None}, expect=(200, 201), label="section " + kind)
    sections = call("GET", "/api/v1/staff/shop/sections", staff) or []
    call("POST", "/api/v1/staff/shop/sections/order", staff, {"ids": [s["id"] for s in sections]})
    banners = call("GET", "/api/v1/staff/shop/banners", staff) or []
    if not banners:
        data = json.dumps({"titleEn": "Books for your next exam", "titleBn": "পরের পরীক্ষার বই",
                           "subtitleEn": "Cash on delivery inside Rajshahi.",
                           "subtitleBn": "রাজশাহীর ভেতরে ক্যাশ অন ডেলিভারি।", "linkUrl": "/books/browse",
                           "visible": True, "startsAt": None, "endsAt": None}).encode()
        image = Image.new("RGB", (1600, 500), "#14304f")
        ImageDraw.Draw(image).ellipse([1100, -120, 1700, 480], fill="#c99a2e")
        out = io.BytesIO()
        image.save(out, "PNG")
        call("POST", "/api/v1/staff/shop/banners", master, parts=[
            ("data", None, "application/json", data), ("image", "banner.png", "image/png", out.getvalue())],
             expect=(200, 201))
    banners = call("GET", "/api/v1/staff/shop/banners", staff) or []
    for banner in banners[:1]:
        call("GET", f"/api/v1/staff/shop/banners/{banner['id']}/image", staff)
        call("GET", f"/api/v1/public/shop/banners/{banner['id']}/image")
    call("GET", "/api/v1/staff/shop/storefront/preview?at=2026-12-20", staff)

    # ---- settings, couriers
    settings = call("GET", "/api/v1/staff/shop/settings", staff)
    if settings:
        call("PUT", "/api/v1/staff/shop/settings", staff, settings, expect=(403,))
        # The advance is switched off for the run, so cash-on-delivery orders are placed at once; put back at the end.
        call("PUT", "/api/v1/staff/shop/settings", master, dict(settings, codAdvance=False, codMaxOpen=20))
    couriers = call("GET", "/api/v1/staff/shop/couriers", staff) or []
    if not couriers:
        call("POST", "/api/v1/staff/shop/couriers", master,
             {"name": "Sample Courier", "trackingUrl": "https://example.com/track/{code}", "active": True, "position": 0},
             expect=(200, 201))
    couriers = call("GET", "/api/v1/staff/shop/couriers", staff) or []
    courier = couriers[0]["id"] if couriers else None

    # ---- public
    for path in ["home", "books", "books?q=penal&sort=RELEVANCE", "books?q=penel", "books?q=zzzznothing",
                 "books?sort=PRICE_ASC&inStock=true&min=100&max=600", "books?sort=DISCOUNT&sale=true",
                 f"books?sort=BEST&category={categories[1]}&tag={tags[1]}&writer={writers[1]}&lang=BN&own=true&publisher=SYMAM%20LAW",
                 "suggest?q=ba", f"books/{first}", f"books/{first}/related", f"books/{first}/cover",
                 f"books/{first}/sample", f"writers/{writers[0]}", "categories", "tags", "info", f"books/{first}/reviews"]:
        call("GET", "/api/v1/public/shop/" + path)
    call("GET", f"/api/v1/public/shop/books/{first}", student, label="student book page")
    if set_id:
        call("GET", f"/api/v1/public/shop/sets/{set_id}")
    call("GET", "/api/v1/staff/shop/search-misses", staff)
    call("DELETE", "/api/v1/staff/shop/search-misses/zzzznothing", staff, expect=(200, 204))

    # ---- wishlist, alerts
    call("PUT", f"/api/v1/shop/wishlist/{first}", student, expect=(204,))
    call("GET", "/api/v1/shop/wishlist", student)
    call("GET", "/api/v1/shop/wishlist/ids", student)
    call("DELETE", f"/api/v1/shop/wishlist/{first}", student, expect=(204,))
    call("PUT", f"/api/v1/shop/wishlist/{ids[4]}", student, expect=(204,))
    call("PUT", f"/api/v1/shop/stock-alerts/{out_book}", student, expect=(204,))
    call("GET", "/api/v1/shop/stock-alerts/ids", student)

    # ---- quote and checkout
    items = [{"bookId": first, "setId": None, "qty": 1}, {"bookId": None, "setId": set_id, "qty": 1}]
    address = {"recipientName": "Sample Student", "phone": "01700000000", "district": "Rajshahi",
               "area": "Shaheb Bazar", "addressLine": "House 1, Road 1"}

    def quote(delivery, chosen=items):
        return call("POST", "/api/v1/public/shop/quote", student, {"items": chosen, "deliveryKind": delivery})

    def checkout(delivery, payment, label, expect=(201,)):
        price = quote(delivery)
        if not price:
            return None
        return call("POST", "/api/v1/shop/orders", student, dict(
            address, items=items, deliveryKind=delivery, paymentKind=payment, note="smoke",
            expectedTotal=price["total"]), expect=expect, label=label)

    def lift_return_block():
        """Two returned orders block the sample student from cash on delivery; lift that so the run can go on."""
        for block in call("GET", "/api/v1/staff/shop/cod-blocks", staff) or []:
            if block.get("reason") == "returned orders":
                call("DELETE", f"/api/v1/staff/shop/cod-blocks/{block['id']}", master, expect=(200, 204))

    lift_return_block()
    anonymous = call("POST", "/api/v1/public/shop/quote", body={"items": items, "deliveryKind": "OUTSIDE"})
    call("POST", "/api/v1/shop/orders", body={}, expect=(401, 403), label="anonymous checkout refused")
    delivery_order = checkout("INSIDE", "COD", "COD checkout")
    pickup_order = checkout("PICKUP", "PICKUP", "pickup checkout")
    # 503 is accepted: the sandbox may be unreachable from this network.
    online_order = checkout("OUTSIDE", "ONLINE", "online checkout", expect=(201, 503))
    if online_order and online_order.get("orderId"):
        url = online_order.get("redirectUrl") or ""
        if "sandbox" not in url:
            results["bad"].append("online checkout redirect is not the sandbox")
    cancel_order = checkout("INSIDE", "COD", "second COD checkout")
    if cancel_order:
        call("POST", f"/api/v1/shop/orders/{cancel_order['orderId']}/cancel", student)
    call("GET", "/api/v1/shop/orders", student)
    call("GET", "/api/v1/shop/last-address", student, expect=(200, 204))

    def action(order, kind, token=master, expect=(200,), **extra):
        return call("POST", f"/api/v1/staff/shop/orders/{order['orderId']}/action", token,
                    dict({"kind": kind}, **extra), expect=expect, label=f"action {kind}")

    if delivery_order:
        action(delivery_order, "PHONE_CONFIRMED", staff, phoneConfirmed=True)
        action(delivery_order, "CONFIRM", staff)
        action(delivery_order, "CONFIRM", staff, expect=(409,))
        action(delivery_order, "NOTE", staff, note="smoke note")
        action(delivery_order, "ADDRESS", staff, address=address)
        action(delivery_order, "PACK", staff)
        action(delivery_order, "SHIP", staff, courierId=courier, trackingCode="TRK1")
        action(delivery_order, "DELIVER", staff)
        action(delivery_order, "CASH_RECEIVED", staff, expect=(403,))
        action(delivery_order, "CASH_RECEIVED")
        call("GET", f"/api/v1/shop/orders/{delivery_order['orderId']}", student)
        call("GET", f"/api/v1/shop/orders/{delivery_order['orderId']}/receipt.pdf", student)
        call("PUT", f"/api/v1/shop/books/{first}/review", student, {"rating": 5, "body": "Clear and useful."},
             expect=(200, 201))
    if pickup_order:
        action(pickup_order, "CONFIRM", staff)
        action(pickup_order, "READY_FOR_PICKUP", staff)
        action(pickup_order, "COLLECT", staff)
    extra = checkout("INSIDE", "COD", "third COD checkout")
    if extra:
        call("POST", "/api/v1/staff/shop/orders/bulk", staff, {"ids": [extra["orderId"]], "action": "PACK"})
        action(extra, "CONFIRM", staff)
        call("POST", "/api/v1/staff/shop/orders/bulk", staff, {"ids": [extra["orderId"]], "action": "PACK"})
        call("POST", "/api/v1/staff/shop/orders/bulk", staff,
             {"ids": [extra["orderId"]], "action": "SHIP", "courierId": courier})
        action(extra, "RETURN", staff, reason="smoke return")
        lift_return_block()
    refund = checkout("INSIDE", "COD", "fourth COD checkout")
    if refund:
        action(refund, "CANCEL", staff, expect=(403,), reason="smoke")
        action(refund, "CANCEL", reason="smoke")
    # A last one stays placed, so the admin pages have an order waiting.
    checkout("INSIDE", "COD", "fifth COD checkout")

    # ---- staff orders, customers, money
    call("GET", "/api/v1/staff/shop/orders", staff)
    listed = call("GET", "/api/v1/staff/shop/orders?status=NEEDS_ACTION&q=Sample&from=2026-01-01&to=2027-01-01", staff)
    if delivery_order:
        order = delivery_order["orderId"]
        call("GET", f"/api/v1/staff/shop/orders/{order}", staff)
        call("GET", f"/api/v1/staff/shop/orders/{order}/invoice.pdf", staff)
        call("GET", f"/api/v1/staff/shop/orders/{order}/slip.pdf", staff)
        call("GET", f"/api/v1/staff/shop/orders/print.pdf?ids={order}&kind=INVOICE", staff)
    call("GET", "/api/v1/staff/shop/orders.csv", staff)
    customers = call("GET", "/api/v1/staff/shop/customers", staff) or {}
    for customer in customers.get("items", [])[:1]:
        call("GET", f"/api/v1/staff/shop/customers/{customer['userId']}", staff)
    call("GET", "/api/v1/staff/shop/cod-blocks", staff)
    blocked = call("POST", "/api/v1/staff/shop/cod-blocks", master, {"phone": "01799999999", "reason": "smoke"},
                   expect=(200, 201))
    if blocked:
        call("DELETE", f"/api/v1/staff/shop/cod-blocks/{blocked['id']}", master, expect=(200, 204))
    call("GET", "/api/v1/staff/shop/overview", staff)
    call("GET", "/api/v1/staff/shop/stock/alerts", staff)

    # ---- reviews
    pending = call("GET", "/api/v1/staff/shop/reviews", staff) or {}
    for review in pending.get("items", [])[:1]:
        call("POST", f"/api/v1/staff/shop/reviews/{review['id']}/approve", staff)
        call("POST", f"/api/v1/staff/shop/reviews/{review['id']}/feature", staff, {"featured": True})
        call("POST", f"/api/v1/staff/shop/reviews/{review['id']}/hide", staff)
        call("POST", f"/api/v1/staff/shop/reviews/{review['id']}/approve", staff)

    # ---- money pages of the rest of the site
    call("GET", "/api/v1/finance/summary?from=2026-12-01&to=2026-12-31", master)
    call("GET", "/api/v1/finance/entries?from=2026-12-01&to=2026-12-31&sources=BOOK_SALES,BOOK_REFUNDS", master)
    call("GET", "/api/v1/payment-records?kind=BOOK", master)
    call("GET", "/api/v1/me/notices", student)
    if settings:
        call("PUT", "/api/v1/staff/shop/settings", master, settings)
        advance = checkout("INSIDE", "COD", "COD checkout with the delivery charge in advance", expect=(201, 409, 503))
        if advance and advance.get("orderId") and settings.get("codAdvance") and not advance.get("redirectUrl"):
            results["bad"].append("COD advance checkout gave no redirect")
    report()


def report():
    print(f"ok={results['ok']} bad={len(results['bad'])}")
    for line in results["bad"]:
        print(" -", line)


if __name__ == "__main__":
    main()
