# ============================================================
# Figure 11: Incremental Training-Size Sensitivity Analysis
#
# Evaluates whether adding more training years improves temporal
# generalisation in the Leave-One-Year-Out (LOYO) framework.
# Median R² and %MAE are plotted as a function of the number
# of training years for Corn, Soybean, and Wheat.
#
# Input:  data/All Results Collection.xlsx (sheet: 3.3 Incremental)
# Output: outputs/figures/incremental_loyo_training_size_summary.pdf
# ============================================================

library(tidyverse)
library(patchwork)
library(readxl)

setwd(dirname(dirname(dirname(rstudioapi::getActiveDocumentContext()$path))))

input_csv <- "data/All Results Collection.xlsx"
output_dir <- dirname("./outputs/figures/")

# Load incremental LOYO results
results <- read_excel(input_csv, sheet = "3.3 Incremental") |>
    mutate(
        Crop = str_trim(Crop),
        Crop = str_to_title(Crop),
        Test_Year = as.numeric(Test_Year),
        N_train_years = as.numeric(N_train_years),
        MAE = as.numeric(MAE),
        R2_corr = as.numeric(R2_corr)
    )

# Mean observed yields by crop and year (bu/ha), used to normalise MAE to %MAE
yield_df <- tribble(
    ~Test_Year, ~Corn, ~Soybean, ~Wheat,
    2014, 127.78, 61.84, NA,
    2015, 102.82, 38.10, 40.92,
    2016, 154.60, 46.09, 51.99,
    2017, 119.77, 51.92, 53.33,
    2018, 88.31, 42.69, 47.77,
    2019, 111.60, 38.70, 44.15,
    2020, 144.20, 56.61, 54.39,
    2021, 147.23, 56.74, 63.35,
    2022, 148.61, 49.87, 58.44,
    2023, 149.31, 48.78, 64.14,
    2024, 75.46, 29.38, 51.51
)

yield_long <- yield_df |>
    pivot_longer(
        cols = -Test_Year,
        names_to = "Crop",
        values_to = "Mean_Yield"
    )

# Compute %MAE by normalising MAE against mean crop yield
plot_data <- results |>
    left_join(yield_long, by = c("Crop", "Test_Year")) |>
    mutate(
        Percent_MAE = (MAE / Mean_Yield) * 100,
        Crop = factor(Crop, levels = c("Corn", "Soybean", "Wheat"))
    ) |>
    filter(!is.na(Percent_MAE), !is.na(R2_corr))

# Aggregate metrics across test years by crop and number of training years
summary_data <- plot_data |>
    group_by(Crop, N_train_years) |>
    summarise(
        n_tests = n(),
        R2_median = median(R2_corr, na.rm = TRUE),
        R2_q25 = quantile(R2_corr, 0.25, na.rm = TRUE),
        R2_q75 = quantile(R2_corr, 0.75, na.rm = TRUE),
        PMAE_median = median(Percent_MAE, na.rm = TRUE),
        PMAE_q25 = quantile(Percent_MAE, 0.25, na.rm = TRUE),
        PMAE_q75 = quantile(Percent_MAE, 0.75, na.rm = TRUE),
        .groups = "drop"
    )

print(summary_data)

# Visual style settings
crop_fills <- c(
    "Corn"    = "white",
    "Soybean" = "grey70",
    "Wheat"   = "grey20"
)

pub_theme <- theme_classic(base_size = 11) +
    theme(
        axis.title = element_text(size = 12),
        axis.text = element_text(size = 10),
        axis.line = element_line(linewidth = 0.7),
        legend.position = "bottom",
        legend.title = element_blank()
    )

# Panel A: Median R² as a function of training set size
p_r2 <- ggplot(
    summary_data,
    aes(x = N_train_years, y = R2_median, group = Crop)
) +
    # # Alternative: shaded IQR ribbons (retained for reference)
    # geom_ribbon(
    #   data = summary_data |> filter(Crop != "Corn"),
    #   aes(ymin = R2_q25, ymax = R2_q75, fill = Crop),
    #   alpha = 0.18,
    #   color = NA
    # ) +
    #
    # # Corn IQR boundary (lower quartile)
    # geom_line(
    #   data = summary_data |> filter(Crop == "Corn"),
    #   aes(y = R2_q25),
    #   color = "black",
    #   linewidth = 0.35,
    #   alpha=0.5,
    #   linetype = "solid",
    #   show.legend = FALSE
    # ) +
    # # Corn IQR boundary (upper quartile)
    # geom_line(
    #   data = summary_data |> filter(Crop == "Corn"),
    #   aes(y = R2_q75),
    #   color = "black",
    #   linewidth = 0.35,
    #   alpha=0.5,
    #   linetype = "solid",
    #   show.legend = FALSE
    # ) +
    geom_line(
        color = "black",
        linewidth = 1.2,
        show.legend = FALSE
    ) +
    geom_line(
        aes(color = Crop),
        linewidth = 0.75,
        show.legend = TRUE
    ) +
    geom_point(
        aes(fill = Crop),
        shape = 21,
        color = "black",
        size = 2.6,
        stroke = 0.5,
        show.legend = TRUE
    ) +
    scale_color_manual(values = crop_fills) +
    scale_fill_manual(values = crop_fills) +
    scale_x_continuous(
        breaks = sort(unique(summary_data$N_train_years))
    ) +
    scale_y_continuous(
        limits = c(0, 0.5),
        breaks = seq(0, 0.5, by = 0.1),
        expand = expansion(mult = c(0, 0.03))
    ) +
    labs(
        x = NULL,
        y = expression(R^2)
    ) +
    pub_theme

# Panel B: Median %MAE as a function of training set size
p_mae <- ggplot(
    summary_data,
    aes(x = N_train_years, y = PMAE_median, group = Crop)
) +
    # # Alternative: shaded IQR ribbons (retained for reference)
    # geom_ribbon(
    #   data = summary_data |> filter(Crop != "Corn"),
    #   aes(ymin = PMAE_q25, ymax = PMAE_q75, fill = Crop),
    #   alpha = 0.18,
    #   color = NA
    # ) +
    #
    # # Corn IQR boundary (lower quartile)
    # geom_line(
    #   data = summary_data |> filter(Crop == "Corn"),
    #   aes(y = PMAE_q25),
    #   color = "black",
    #   linewidth = 0.35,
    #   alpha=0.5,
    #   linetype = "solid",
    #   show.legend = FALSE
    # ) +
    #
    # # Corn IQR boundary (upper quartile)
    # geom_line(
    #   data = summary_data |> filter(Crop == "Corn"),
    #   aes(y = PMAE_q75),
    #   color = "black",
    #   linewidth = 0.35,
    #   alpha=0.5,
    #   linetype = "solid",
    #   show.legend = FALSE
    # ) +
    geom_line(
        color = "black",
        linewidth = 1.2,
        show.legend = FALSE
    ) +
    geom_line(
        aes(color = Crop),
        linewidth = 0.75,
        show.legend = TRUE
    ) +
    geom_point(
        aes(fill = Crop),
        shape = 21,
        color = "black",
        size = 2.6,
        stroke = 0.5,
        show.legend = TRUE
    ) +
    scale_color_manual(values = crop_fills) +
    scale_fill_manual(values = crop_fills) +
    scale_x_continuous(
        breaks = sort(unique(summary_data$N_train_years))
    ) +
    scale_y_continuous(
        limits = c(10, 40),
        breaks = seq(10, 40, by = 10),
        expand = expansion(mult = c(0, 0.03))
    ) +
    labs(
        x = "Number of training years",
        y = "%MAE"
    ) +
    pub_theme

# Assemble multi-panel figure and export
final_plot <- p_r2 / p_mae +
    plot_layout(guides = "collect") &
    theme(legend.position = "bottom")
final_plot

ggsave(
    file.path(output_dir, "incremental_loyo_training_size_summary.pdf"),
    final_plot,
    width = 7,
    height = 5.5,
    units = "in"
)
