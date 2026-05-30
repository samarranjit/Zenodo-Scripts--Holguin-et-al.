# ============================================================
# Leave-One-Year-Out (LOYO) Cross-Validation — Random Forest
#
# Trains a Random Forest model on all years except one and
# evaluates predictions on the held-out year, iterating over
# all available years. Reports per-year and overall R², MAE,
# and RMSE. Optionally exports per-year observed vs. predicted
# scatterplots.
# ============================================================

library(tidyverse)
library(ranger)
library(readxl)
library(glue)

setwd(dirname(dirname(dirname(rstudioapi::getActiveDocumentContext()$path))))

# Path to the input Excel file containing training data
excel_file <- "data/LOYO_Inputs/Corn/Corn_Training_Table_2014_2024.xlsx"
# Change this path to load a different crop
# "data/LOYO_Inputs/Soybean/Soybean_Training_Table_2014_2024.xlsx"
# "data/LOYO_Inputs/Wheat/Wheat_Training_Table_2014_2024.xlsx"

# Sheet index or name to read from the input file
df <- read_excel(excel_file, sheet = 1)

# Columns to exclude from the predictor set
exclude_cols <- c("Year", "system:index", "b1", ".geo")

# Number of trees in the random forest ensemble
n_trees <- 150

# Set to TRUE to export per-year observed vs. predicted scatterplots
save_plots <- FALSE
plots_dir <- "plots"
if (save_plots && !dir.exists(plots_dir)) dir.create(plots_dir)

# ---- Data preparation -----------------------------------------------

df <- df |> mutate(Year = as.integer(Year))

all_cols <- names(df)
predictors <- setdiff(all_cols, exclude_cols)

df <- df |> mutate(across(all_of(predictors), as.numeric))

# ---- Accuracy metrics -----------------------------------------------

# Computes prediction accuracy metrics: sample size, R², and MAE
compute_metrics <- function(actual, pred) {
  ok <- !(is.na(actual) | is.na(pred))
  actual <- actual[ok]
  pred <- pred[ok]

  n <- length(actual)
  if (n == 0) {
    return(list(N = 0, R2_corr = NA, MAE = NA))
  }

  corr <- suppressWarnings(cor(actual, pred, use = "complete.obs"))

  list(
    N = n,
    R2_corr = corr^2,
    MAE = mean(abs(pred - actual))
  )
}

# ---- LOYO cross-validation loop -------------------------------------

years <- sort(unique(df$Year))
results_list <- list()
predictions_all <- list()

for (test_year in years) {
  message(glue("Running LOYO for test year {test_year}..."))

  train_df <- df |>
    filter(Year != test_year) |>
    drop_na(b1)
  test_df <- df |> filter(Year == test_year)

  train_df <- train_df |> drop_na(all_of(predictors))

  rf_formula <- reformulate(predictors, response = "b1")

  rf <- ranger(
    formula = rf_formula,
    data = as.data.frame(train_df),
    num.trees = n_trees,
    mtry = NULL, # ranger default: sqrt(number of predictors)
    write.forest = TRUE,
    seed = 42
  )

  test_pred <- predict(rf, data = as.data.frame(test_df[predictors]))$predictions

  pred_tbl <- test_df |>
    select(Year, `system:index`, b1) |>
    mutate(
      predicted = test_pred,
      abs_error = abs(predicted - b1),
      error = predicted - b1
    )

  predictions_all[[as.character(test_year)]] <- pred_tbl

  met <- compute_metrics(pred_tbl$b1, pred_tbl$predicted)

  results_list[[as.character(test_year)]] <- tibble(
    Year = test_year,
    N_test = met$N,
    R2_corr = met$R2_corr,
    MAE = met$MAE
  )

  # Export per-year observed vs. predicted scatterplot
  if (save_plots) {
    plot_df <- pred_tbl |> filter(!is.na(b1) & !is.na(predicted))
    p <- ggplot(plot_df, aes(x = b1, y = predicted)) +
      geom_point(alpha = 0.4) +
      geom_abline(slope = 1, intercept = 0, color = "red", linetype = "dashed") +
      theme_minimal() +
      labs(
        title = glue("LOYO Result - Test Year {test_year}"),
        subtitle = glue("R²={round(met$R2_corr,3)}, MAE={round(met$MAE,1)}"),
        x = "Observed yield (b1)",
        y = "Predicted yield"
      )
    ggsave(file.path(plots_dir, glue("scatter_{test_year}.png")), p, width = 6, height = 5)
  }
}

# ---- Aggregate results and write outputs ----------------------------

yearly_metrics <- bind_rows(results_list) |> arrange(Year)
predictions_combined <- bind_rows(predictions_all, .id = "TestYear")
yearly_metrics <- yearly_metrics |> mutate(Year = as.character(Year))

overall <- compute_metrics(predictions_combined$b1, predictions_combined$predicted)
overall_tbl <- tibble(
  Year = "Overall",
  N_test = overall$N,
  R2_corr = overall$R2_corr,
  MAE = overall$MAE
)

if (!dir.exists("./outputs")) dir.create("./outputs", recursive = TRUE)

write_csv(predictions_combined, "./outputs/loyo_predictions.csv")
write_csv(yearly_metrics, "./outputs/loyo_yearly_metrics.csv")
write_csv(bind_rows(yearly_metrics, overall_tbl), "./outputs/loyo_metrics_with_overall.csv")

print("===== Yearly Metrics =====")
print(yearly_metrics)

print("===== Overall Metrics =====")
print(overall_tbl)

message("LOYO predictions saved to ./outputs/loyo_predictions.csv")
message("Yearly metrics saved to ./outputs/loyo_yearly_metrics.csv")
message("Scatterplots saved to ./plots/ (if enabled)")
