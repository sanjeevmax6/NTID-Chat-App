# predict_wer_params.py
import sys
from sklearn.linear_model import LinearRegression
import numpy as np
import json

# Loading target WER from command line
target = float(sys.argv[1])

# Training data
X = np.array([
    [0.7, 0.05],
    [0.7, 0.04],
    [0.7, 0.06],
    [0.65, 0.05],
    [0.65, 0.02],
    [0.675, 0.06],
    [0.625, 0.03],
])
y = np.array([0.2028, 0.1945, 0.2254, 0.1703, 0.1774, 0.1243, 0.0842])

model = LinearRegression().fit(X, y)
a, b = model.coef_
c = model.intercept_

# Inverting and finding a valid solution
for m in np.linspace(0.4, 0.7, 30):
    p = (target - c - a * m) / b
    if 0.01 <= p <= 0.15:
        print(json.dumps({ "modifier": round(m, 4), "precision": round(p, 4) }))
        break
