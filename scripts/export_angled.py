"""Renders the art side's angled Kitchen counter area (room + furniture layers) into the game's art folder,
until the art build exports it itself. Run: python3 -I export_angled.py <art generator dir> <out dir>"""
import base64, json, os, sys
GEN, OUT = sys.argv[1], sys.argv[2]
sys.path.insert(0, GEN)
from compose import angled as A
from compose.angled_kitchen import C, room
K = 3
os.makedirs(OUT, exist_ok=True)
meta = {"camera": {"dx": A.DX, "dy": A.DY, "F": A.F, "D": A.D}, "pieces": []}
im = room.render(K).to_image(K).convert("RGBA")
im.save(os.path.join(OUT, "ang_bg_kitchen.png"), optimize=True)
meta["background"] = {"id": "ang_bg_kitchen", "file": "angled/ang_bg_kitchen.png", "w": room.w, "h": room.h, "hdScale": K, "bleed": [room.bx, room.by]}
for name, (p, X, Y) in C.pieces.items():
    sx, sy = A.world_to_screen(X, Y, 0)
    x, y = sx - p.L.pad, sy - p.L.base
    layers = [("body", p)] + ([("front", p.front())] if p.split else [])
    out = []
    for tag, s in layers:
        fid = f"{p.id}_{name}_{tag}"
        s.render(K).to_image(K).convert("RGBA").save(os.path.join(OUT, fid + ".png"), optimize=True)
        # Where the layer is solid, one bit per room px, for taps and hiding.
        a = s.render(K).to_image(K).convert("RGBA").split()[3].resize((s.w, s.h)).point(lambda v: 255 if v > 128 else 0)
        bits = bytearray((s.w * s.h + 7) // 8)
        for i, v in enumerate(a.getdata()):
            if v: bits[i >> 3] |= 1 << (i & 7)
        out.append({"layer": tag, "id": fid, "file": f"angled/{fid}.png", "mask": base64.b64encode(bytes(bits)).decode()})
    meta["pieces"].append({"name": name, "id": p.id, "X": X, "Y": Y, "wd": p.w_, "d": p.d_, "h": p.h_, "split": bool(p.split),
                           "x": round(x, 2), "y": round(y, 2), "w": p.w, "hpx": p.h, "hdScale": K, "layers": out,
                           "surfaces": {k: list(v) for k, v in p.surfaces.items()}})
json.dump(meta, open(os.path.join(OUT, "angled.json"), "w"), indent=1)
print(len(meta["pieces"]), "pieces")
