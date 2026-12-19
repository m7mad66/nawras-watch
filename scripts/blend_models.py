"""Blend two models trained from the same start: new = (1 - w) * run 3 + w * run 4. Usage: blend_models.py 0.6 out.pt (expects nawras_v3.pt and nawras_v4.pt here)"""
import torch,copy,sys
a=torch.load("nawras_v3.pt",map_location="cpu",weights_only=False); b=torch.load("nawras_v4.pt",map_location="cpu",weights_only=False)
A=(a.get("ema") or a["model"]).float().state_dict(); m=(b.get("ema") or b["model"]).float(); B=m.state_dict()
assert A.keys()==B.keys(); w=float(sys.argv[1])
m.load_state_dict({k:(A[k]*(1-w)+B[k]*w if B[k].is_floating_point() else B[k]) for k in B}); b["model"]=m.half(); b["ema"]=None; b["optimizer"]=None; torch.save(b,sys.argv[2]); print("saved",sys.argv[2])
