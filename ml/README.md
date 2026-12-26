# Commute match-time and fair-fare predictor

`train_commute_model.py` builds 5,000 deterministic synthetic Bengaluru commute examples from Konanakunte Cross, Pattanagere, Kengeri, Yelachenahalli, and Gottigere to RVITM. It engineers cyclic hour encodings (`sin_hour`, `cos_hour`), weekend and lecture-rush indicators (8:00–9:30, 13:15–14:15, and 16:15–17:30), Haversine distance in kilometres, active-pool count, and vehicle class.

Two random-forest regressors use 50 bootstrap-sampled trees, maximum depth 6, and seed 42. The pipeline prefers scikit-learn `RandomForestRegressor` and falls back to an equivalent pure-Python CART trainer when scikit-learn or one of its native extensions cannot be imported. An 80/20 seeded train-validation split reports MAE and R²; production models are then refit on all 5,000 rows. Each tree is exported to `src/lib/commuteModel.json`, where the TypeScript inference engine traverses the same learned splits synchronously without a server call.

Run with Python 3.10+:

```sh
python -m pip install -r ml/requirements.txt
python ml/train_commute_model.py
```

The pure-Python fallback uses only the standard library and does not require installing the optional scikit-learn dependency. The data is synthetic and is useful for demonstrating feature engineering, evaluation, model export, and client-side inference. Validate predictions against consented, anonymized operational trip data before using them for customer pricing or service-level promises.
