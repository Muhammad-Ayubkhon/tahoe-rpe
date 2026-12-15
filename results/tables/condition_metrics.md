| condition | MAE | MAE_ci_low | MAE_ci_high | RMSE | RMSE_ci_low | RMSE_ci_high | Spearman | Spearman_within | bias | n | models_selected |
|---|---|---|---|---|---|---|---|---|---|---|---|
| early/spatial | 1.862 | 1.531 | 2.203 | 2.322 | 1.944 | 2.685 | -0.052 | 0.248 | -0.177 | 133 | Ridge(alpha=1e+04)×7; RandomForestRegressor(max_depth=None, max_features=0.33, min_samples_leaf=8)×2; RandomForestRegressor(max_depth=4, max_features=0.33, min_samples_leaf=8)×1; Ridge(alpha=1e+03)×1; Ridge(alpha=3.16e+03)×1 |
| late/spatial | 1.829 | 1.521 | 2.110 | 2.204 | 1.903 | 2.460 | 0.174 | 0.393 | -0.002 | 133 | RandomForestRegressor(max_depth=None, max_features=0.33, min_samples_leaf=8)×5; Ridge(alpha=1e+04)×3; RandomForestRegressor(max_depth=4, max_features=0.33, min_samples_leaf=3)×2; GradientBoostingRegressor(learning_rate=0.1, max_depth=3)×1; RandomForestRegressor(max_depth=4, max_features=0.33, min_samples_leaf=8)×1 |
| early/spatiotemporal | 1.907 | 1.570 | 2.245 | 2.338 | 1.965 | 2.670 | -0.112 | 0.333 | -0.000 | 133 | Ridge(alpha=1e+04)×5; Ridge(alpha=316)×3; Ridge(alpha=1e+03)×2; Ridge(alpha=3.16e+03)×2 |
| late/spatiotemporal | 1.891 | 1.499 | 2.340 | 2.377 | 1.890 | 2.894 | 0.163 | 0.426 | -0.232 | 133 | Ridge(alpha=3.16e+03)×9; GradientBoostingRegressor(learning_rate=0.1, max_depth=3)×1; Ridge(alpha=1e+03)×1; Ridge(alpha=1e+04)×1 |
| early/temporal_cnn | 1.821 | 1.440 | 2.212 | 2.264 | 1.858 | 2.644 | 0.139 | 0.218 | -0.020 | 133 | RepCNN(epochs=5)×8; RepCNN(epochs=6)×3; RepCNN(epochs=18)×1 |
| late/temporal_cnn | 1.831 | 1.501 | 2.143 | 2.234 | 1.908 | 2.524 | 0.105 | 0.303 | -0.009 | 133 | RepCNN(epochs=5)×8; RepCNN(epochs=7)×2; RepCNN(epochs=10)×1; RepCNN(epochs=8)×1 |
| early/dummy | 1.820 | 1.518 | 2.131 | 2.222 | 1.886 | 2.534 | -0.485 | nan | 0.003 | 133 | Dummy(mean)×12 |
| late/dummy | 1.820 | 1.518 | 2.131 | 2.222 | 1.886 | 2.534 | -0.485 | nan | 0.003 | 133 | Dummy(mean)×12 |
