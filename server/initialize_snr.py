import sys
import json
import os

# Constants
ALLOWED = (0.05, 0.10, 0.15)

SNR_BY_WER = {
    # 0.05: 25.0,   # ~5% WER band
    # 0.10: 21.0,   # ~10% WER band
    # 0.15: 17.0,   # ~15% WER band
    0.05: 13.0,   # ~5% WER band
    0.10: 12.5,   # ~10% WER band
    0.15: 10.0,   # ~15% WER band
    # Data obtained from base paper: https://www.mitre.org/sites/default/files/pdf/06_1154.pdf, and other online resources
}

# Controller gains and sane bounds
KP = 3.0
KI = 0.2
SNR_MIN_DB = 5.0
SNR_MAX_DB = 35.0

def main():
    if len(sys.argv) < 2:
        print(json.dumps({})) # fall back if nothing is provided (1st argument is module name)
        return
    
    try:
        target = float(sys.argv[1])
    except Exception:
        print(json.dumps({}))
        return
    
    if target not in ALLOWED:
        print("Allowed WERs at this point of development are", ALLOWED)
        return

    out = {
        "target_wer": round(target, 4),
        "snr_db": round(SNR_BY_WER[target], 2),
        "kp": KP,
        "ki": KI,
        "snr_min_db": SNR_MIN_DB,
        "snr_max_db": SNR_MAX_DB,
        # legacy fields for static noise injection
        "modifier": None,
        "precision": None
    }
    print(json.dumps(out))

if __name__ == "__main__":
    main()




