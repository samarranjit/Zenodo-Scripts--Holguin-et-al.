# ============================================================
# Incremental Leave-One-Year-Out (LOYO) Training-Size Analysis
#
# Evaluates how Random Forest predictive accuracy changes as the
# number of training years increases. For each test year, models
# are trained on incrementally larger sets of the remaining years,
# prioritising years closest to the test year. Results are
# aggregated across Corn, Soybean, and Wheat.
#
# Input:  data/Incremental_Year_Analysis_Inputs/<Crop>/<Crop>_Training_Table_2014_2024.xlsx
# Output: outputs/incremental_loyo_training_size_results_all_crops.csv
#         outputs/incremental_loyo_training_size_predictions_all_crops.csv
# ============================================================

library(tidyverse)
library(ranger)
library(readxl)
library(glue)

setwd(dirname(dirname(dirname(rstudioapi::getActiveDocumentContext()$path))))

output_dir <- "./outputs/figures"

if (!dir.exists(output_dir)) {
    dir.create(output_dir, recursive = TRUE)
}

crop_files <- tibble(
    Crop = c("Corn", "Soybean", "Wheat"),
    File = c(
        file.path("data/Incremental_Year_Analysis_Inputs/Corn/Corn_Training_Table_2014_2024.xlsx"),
        file.path("data/Incremental_Year_Analysis_Inputs/Soybean/Soybean_Training_Table_2014_2024.xlsx"),
        file.path("data/Incremental_Year_Analysis_Inputs/Wheat/Wheat_Training_Table_2014_2024.xlsx")
    )
)

# Random forest hyperparameters
n_trees <- 150
seed_value <- 42

# Computes prediction accuracy metrics: sample size, R², MAE, RMSE, and Bias
compute_metrics <- function(actual, pred) {
    ok <- !(is.na(actual) | is.na(pred))
    actual <- actual[ok]
    pred <- pred[ok]

    n <- length(actual)

    if (n == 0) {
        return(tibble(
            N_test = 0,
            R2_corr = NA_real_,
            MAE = NA_real_,
            RMSE = NA_real_,
            Bias = NA_real_
        ))
    }

    corr <- suppressWarnings(cor(actual, pred, use = "complete.obs"))

    tibble(
        N_test = n,
        R2_corr = corr^2,
        MAE = mean(abs(pred - actual)),
        RMSE = sqrt(mean((pred - actual)^2)),
        Bias = mean(pred - actual)
    )
}

# Orders training years by proximity to the test year: preceding years first
# (most recent first), followed by future years (earliest first).
get_ordered_training_years <- function(all_years, test_year) {
    previous_years <- all_years[all_years < test_year] |>
        sort(decreasing = TRUE)

    future_years <- all_years[all_years > test_year] |>
        sort(decreasing = FALSE)

    c(previous_years, future_years)
}

# Runs the incremental LOYO analysis for a single crop.
# For each test year, models are trained on 1 to N-1 available years and
# evaluated on the held-out year; training years are added in order of proximity.
run_crop_incremental_loyo <- function(crop_name, excel_file) {
    message("\n====================================================")
    message(glue("Running incremental LOYO training-size analysis: {crop_name}"))
    message("====================================================")

    if (!file.exists(excel_file)) {
        stop(glue("File not found: {excel_file}"))
    }

    df <- read_excel(excel_file, sheet = 1)
    df <- df |> rename_with(make.names)

    df <- df |>
        mutate(
            Year = as.integer(Year),
            b1 = suppressWarnings(as.numeric(b1))
        )

    # Columns to exclude from the predictor set
    exclude_cols <- c(
        "Year",
        "system.index",
        "b1",
        "X.geo",
        ".geo",
        "random"
    )

    predictors <- setdiff(names(df), exclude_cols)

    df <- df |>
        mutate(across(all_of(predictors), ~ suppressWarnings(as.numeric(.)))) |>
        filter(!is.na(b1))

    years <- sort(unique(df$Year))

    message(glue("Years found for {crop_name}: {paste(years, collapse = ', ')}"))

    results_list <- list()
    predictions_list <- list()

    for (test_year in years) {
        ordered_train_years <- get_ordered_training_years(years, test_year)

        if (length(ordered_train_years) < 1) next

        for (k in seq_along(ordered_train_years)) {
            train_years <- ordered_train_years[1:k]

            message(glue(
                "{crop_name}: test {test_year}; train size {k}; train years = {paste(train_years, collapse = ', ')}"
            ))

            train_df <- df |>
                filter(Year %in% train_years) |>
                drop_na(all_of(c("b1", predictors)))

            test_df <- df |>
                filter(Year == test_year) |>
                drop_na(all_of(predictors))

            if (nrow(train_df) == 0 || nrow(test_df) == 0) {
                warning(glue("Skipping {crop_name}, test {test_year}, k={k}: missing training or test rows."))
                next
            }

            rf_formula <- reformulate(predictors, response = "b1")

            rf <- ranger(
                formula = rf_formula,
                data = as.data.frame(train_df),
                num.trees = n_trees,
                mtry = NULL,
                write.forest = TRUE,
                seed = seed_value
            )

            test_pred <- predict(
                rf,
                data = as.data.frame(test_df[predictors])
            )$predictions

            id_cols <- intersect(c("Year", "system.index", "X.geo", ".geo"), names(test_df))

            pred_tbl <- test_df |>
                select(any_of(id_cols), b1) |>
                mutate(
                    Crop = crop_name,
                    Test_Year = test_year,
                    N_train_years = k,
                    Training_Years = paste(sort(train_years), collapse = "-"),
                    predicted = test_pred,
                    error = predicted - b1,
                    abs_error = abs(predicted - b1)
                ) |>
                relocate(Crop, Test_Year, N_train_years, Training_Years)

            met <- compute_metrics(pred_tbl$b1, pred_tbl$predicted)

            result_tbl <- tibble(
                Crop = crop_name,
                Test_Year = test_year,
                N_train_years = k,
                Training_Years = paste(sort(train_years), collapse = "-"),
                N_train = nrow(train_df)
            ) |>
                bind_cols(met)

            key <- paste(crop_name, test_year, k, sep = "_")

            results_list[[key]] <- result_tbl
            predictions_list[[key]] <- pred_tbl
        }
    }

    list(
        results = bind_rows(results_list),
        predictions = bind_rows(predictions_list)
    )
}

# Execute the incremental analysis for all three crops
all_results <- list()
all_predictions <- list()

for (i in seq_len(nrow(crop_files))) {
    crop_name <- crop_files$Crop[i]
    excel_file <- crop_files$File[i]

    out <- run_crop_incremental_loyo(crop_name, excel_file)

    all_results[[crop_name]] <- out$results
    all_predictions[[crop_name]] <- out$predictions
}

results_all <- bind_rows(all_results)
predictions_all <- bind_rows(all_predictions)

# Write results to disk
results_path <- file.path("./outputs/incremental_loyo_training_size_results_all_crops.csv")
predictions_path <- file.path("./outputs/incremental_loyo_training_size_predictions_all_crops.csv")

write_csv(results_all, results_path)
write_csv(predictions_all, predictions_path)

message("\nSaved results to: ", results_path)
message("Saved predictions to: ", predictions_path)

print(results_all)
