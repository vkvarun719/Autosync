"""Train and export commute wait-time and fair-fare random forest models."""

from __future__ import annotations

import json
import math
import random
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, TypedDict

ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = ROOT / "src" / "lib" / "commuteModel.json"
FEATURE_NAMES = [
    "sin_hour",
    "cos_hour",
    "is_weekend",
    "is_lecture_rush",
    "distance_km",
    "active_pools_count",
    "is_cab",
]
HUBS = [
    ("Konanakunte Cross", 12.8850, 77.5730),
    ("Pattanagere", 12.9228, 77.5285),
    ("Kengeri", 12.9177, 77.4830),
    ("Yelachenahalli", 12.8960, 77.5702),
    ("Gottigere", 12.8564, 77.5888),
]
RVITM = (12.8731, 77.5789)


class SerializedTree(TypedDict):
    left: list[int]
    right: list[int]
    feature: list[int]
    threshold: list[float]
    value: list[float]


class SerializedForest(TypedDict):
    trees: list[SerializedTree]


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius_km = 6371.0
    lat_delta = math.radians(lat2 - lat1)
    lng_delta = math.radians(lng2 - lng1)
    a = (
        math.sin(lat_delta / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(lng_delta / 2) ** 2
    )
    return radius_km * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def is_lecture_rush(hour: int, minute: int) -> bool:
    minute_of_day = hour * 60 + minute
    return any(
        start <= minute_of_day < end
        for start, end in ((8 * 60, 9 * 60 + 30), (13 * 60 + 15, 14 * 60 + 15), (16 * 60 + 15, 17 * 60 + 30))
    )


def make_dataset() -> tuple[list[list[float]], list[float], list[float]]:
    rng = random.Random(42)
    features: list[list[float]] = []
    waits: list[float] = []
    fares: list[float] = []
    first_day = datetime(2025, 1, 1)

    for _ in range(5000):
        hub_name, hub_lat, hub_lng = rng.choice(HUBS)
        day = first_day + timedelta(days=rng.randrange(730))
        hour = rng.randrange(6, 23)
        minute = rng.randrange(60)
        weekend = day.weekday() >= 5
        rush = is_lecture_rush(hour, minute) and not weekend
        distance_km = haversine_km(hub_lat, hub_lng, *RVITM)
        active_pools = rng.randrange(13)
        is_cab = rng.randrange(2)
        sin_hour = math.sin(2 * math.pi * hour / 24)
        cos_hour = math.cos(2 * math.pi * hour / 24)

        features.append([
            sin_hour,
            cos_hour,
            float(weekend),
            float(rush),
            distance_km,
            float(active_pools),
            float(is_cab),
        ])

        rush_wait = 1.35 if rush else 0.0
        weekend_wait = -0.25 if weekend else 0.0
        hub_wait = 0.25 if hub_name in ("Pattanagere", "Kengeri") else 0.0
        waits.append(max(
            0.5,
            0.7 + active_pools * 0.48 + rush_wait + weekend_wait + hub_wait + rng.gauss(0, 0.55),
        ))

        road_distance_km = max(1.0, distance_km * 1.35)
        auto_fare = max(30.0, 30.0 + max(0.0, road_distance_km - 2.0) * 15.0)
        demand_surcharge = 1.0 + (0.08 if rush else 0.0) + min(active_pools, 10) * 0.008
        fares.append(max(
            30.0,
            auto_fare * (1.3 if is_cab else 1.0) * demand_surcharge + rng.gauss(0, 5.0),
        ))

    return features, waits, fares


def serialize_forest(model: Any) -> SerializedForest:
    trees: list[SerializedTree] = []
    for estimator in model.estimators_:
        tree = estimator.tree_
        trees.append({
            "left": [int(value) for value in tree.children_left],
            "right": [int(value) for value in tree.children_right],
            "feature": [int(value) for value in tree.feature],
            "threshold": [float(value) for value in tree.threshold],
            "value": [float(node[0][0]) for node in tree.value],
        })
    return {"trees": trees}


def train_and_evaluate(
    features: list[list[float]],
    targets: list[float],
    label: str,
) -> SerializedForest:
    try:
        from sklearn.ensemble import RandomForestRegressor
        from sklearn.metrics import mean_absolute_error, r2_score
        from sklearn.model_selection import train_test_split
    except ImportError:
        return train_and_evaluate_pure_python(features, targets, label)

    x_train, x_validation, y_train, y_validation = train_test_split(
        features, targets, test_size=0.2, random_state=42
    )
    validation_model = RandomForestRegressor(
        n_estimators=50, max_depth=6, random_state=42
    )
    validation_model.fit(x_train, y_train)
    predictions = validation_model.predict(x_validation)
    print(
        f"{label}: MAE={mean_absolute_error(y_validation, predictions):.3f}, "
        f"R²={r2_score(y_validation, predictions):.3f}"
    )

    production_model = RandomForestRegressor(
        n_estimators=50, max_depth=6, random_state=42
    )
    production_model.fit(features, targets)
    return serialize_forest(production_model)


def regression_metrics(actual: list[float], predicted: list[float]) -> tuple[float, float]:
    mae = sum(abs(expected - estimate) for expected, estimate in zip(actual, predicted)) / len(actual)
    mean = sum(actual) / len(actual)
    total_sum_squares = sum((expected - mean) ** 2 for expected in actual)
    residual_sum_squares = sum(
        (expected - estimate) ** 2 for expected, estimate in zip(actual, predicted)
    )
    r_squared = 1.0 - residual_sum_squares / total_sum_squares if total_sum_squares else 0.0
    return mae, r_squared


def fit_regression_tree(
    features: list[list[float]],
    targets: list[float],
    sample_indices: list[int],
    max_depth: int = 6,
) -> SerializedTree:
    left: list[int] = []
    right: list[int] = []
    split_feature: list[int] = []
    thresholds: list[float] = []
    values: list[float] = []
    feature_count = len(features[0])

    def add_node(indices: list[int], depth: int) -> int:
        node = len(left)
        left.append(-1)
        right.append(-1)
        split_feature.append(-2)
        thresholds.append(-2.0)
        values.append(sum(targets[index] for index in indices) / len(indices))
        if depth >= max_depth or len(indices) < 2:
            return node

        parent_sum = sum(targets[index] for index in indices)
        parent_square_sum = sum(targets[index] ** 2 for index in indices)
        parent_sse = parent_square_sum - parent_sum * parent_sum / len(indices)
        best_gain = 0.0
        best_feature = -1
        best_threshold = 0.0
        best_position = 0
        best_order: list[int] | None = None

        for feature_index in range(feature_count):
            order = sorted(indices, key=lambda index: features[index][feature_index])
            left_sum = 0.0
            left_square_sum = 0.0
            for position in range(1, len(order)):
                previous_target = targets[order[position - 1]]
                left_sum += previous_target
                left_square_sum += previous_target * previous_target
                current_value = features[order[position]][feature_index]
                previous_value = features[order[position - 1]][feature_index]
                if current_value == previous_value:
                    continue

                right_count = len(order) - position
                right_sum = parent_sum - left_sum
                right_square_sum = parent_square_sum - left_square_sum
                left_sse = left_square_sum - left_sum * left_sum / position
                right_sse = right_square_sum - right_sum * right_sum / right_count
                gain = parent_sse - left_sse - right_sse
                if gain > best_gain:
                    best_gain = gain
                    best_feature = feature_index
                    best_threshold = (previous_value + current_value) / 2.0
                    best_position = position
                    best_order = order

        if best_order is None:
            return node

        split_feature[node] = best_feature
        thresholds[node] = best_threshold
        left[node] = add_node(best_order[:best_position], depth + 1)
        right[node] = add_node(best_order[best_position:], depth + 1)
        return node

    add_node(sample_indices, 0)
    return {
        "left": left,
        "right": right,
        "feature": split_feature,
        "threshold": thresholds,
        "value": values,
    }


def predict_tree(tree: SerializedTree, row: list[float]) -> float:
    left = tree["left"]
    right = tree["right"]
    features = tree["feature"]
    thresholds = tree["threshold"]
    values = tree["value"]
    node = 0
    while left[node] != -1:
        feature_index = features[node]
        node = left[node] if row[feature_index] <= thresholds[node] else right[node]
    return values[node]


def train_pure_python_forest(
    features: list[list[float]],
    targets: list[float],
    seed: int,
    tree_count: int = 50,
) -> SerializedForest:
    rng = random.Random(seed)
    tree_count_result = []
    sample_count = len(features)
    for _ in range(tree_count):
        bootstrap = [rng.randrange(sample_count) for _ in range(sample_count)]
        tree_count_result.append(fit_regression_tree(features, targets, bootstrap))
    return {"trees": tree_count_result}


def train_and_evaluate_pure_python(
    features: list[list[float]],
    targets: list[float],
    label: str,
) -> SerializedForest:
    split_rng = random.Random(42)
    order = list(range(len(features)))
    split_rng.shuffle(order)
    validation_size = len(order) // 5
    validation_indices = order[:validation_size]
    training_indices = order[validation_size:]
    training_features = [features[index] for index in training_indices]
    training_targets = [targets[index] for index in training_indices]
    validation_features = [features[index] for index in validation_indices]
    validation_targets = [targets[index] for index in validation_indices]

    validation_forest = train_pure_python_forest(
        training_features, training_targets, seed=42
    )
    validation_predictions = [
        sum(predict_tree(tree, row) for tree in validation_forest["trees"])
        / len(validation_forest["trees"])
        for row in validation_features
    ]
    mae, r_squared = regression_metrics(validation_targets, validation_predictions)
    print(f"{label}: MAE={mae:.3f}, R2={r_squared:.3f} (pure-Python validation)")

    return train_pure_python_forest(features, targets, seed=42)


def main() -> None:
    features, waits, fares = make_dataset()
    wait_model = train_and_evaluate(features, waits, "Expected wait (minutes)")
    fare_model = train_and_evaluate(features, fares, "Fair fare (INR)")

    artifact = {
        "featureNames": FEATURE_NAMES,
        "waitModel": wait_model,
        "fareModel": fare_model,
    }
    MODEL_PATH.write_text(json.dumps(artifact, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Exported {len(features)} training rows to {MODEL_PATH.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
