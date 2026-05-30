# ============================================================
# LOYO Performance Summary — Boxplot Figure
#
# Produces a two-panel boxplot summarising Leave-One-Year-Out
# (LOYO) cross-validation performance across crops.
# Panel A: R² distribution; Panel B: %MAE distribution.
#
# ============================================================

library(tidyverse)
library(patchwork)
library(readxl)

setwd(dirname(dirname(dirname(rstudioapi::getActiveDocumentContext()$path))))

# Load LOYO performance results; modify the sheet name to load a different experimental scenario
df <- readxl::read_excel("data/LOYO_Inputs/All Results Collection.xlsx",
  sheet = "3.2 LOYO"
)
# Choose the appropriate sheet name for other scenarios:
# "1.1 Single Crop Yield"
# "1.2 Unknown Fields"
# "3.1 In-Season"
# "3.2 LOYO"

names(df) <- names(df) |>
  str_replace_all("R²", "R2") |>
  str_replace_all("\\s+", " ")

df <- df |>
  mutate(
    across(
      -Year,
      ~ na_if(as.character(.), "-")
    )
  ) |>
  mutate(
    across(
      -Year,
      as.numeric
    )
  )

# Mean observed yields by crop and year (bu/ha), used to normalise MAE to %MAE
yield_df <- tribble(
  ~Year, ~Corn, ~Soybean, ~Wheat,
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

df_long <- df |>
  pivot_longer(
    cols = -Year,
    names_to = c("Crop", "Metric"),
    names_sep = " ",
    values_to = "Value"
  ) |>
  mutate(
    Crop = factor(Crop, levels = c("Corn", "Soybean", "Wheat")),
    Metric = recode(Metric,
      "R2"  = "R²",
      "MAE" = "MAE"
    )
  )

yield_long <- yield_df |>
  pivot_longer(
    cols = -Year,
    names_to = "Crop",
    values_to = "Yield"
  )

# Normalise MAE by mean crop yield to obtain %MAE for cross-crop comparability
df_long <- df_long |>
  left_join(yield_long, by = c("Year", "Crop")) |>
  mutate(
    Value = if_else(
      Metric == "MAE",
      (Value / Yield) * 100,
      Value
    ),
    Metric = recode(Metric, "MAE" = "%MAE")
  )

# Grayscale fill palette for publication-ready figures
crop_colors <- c(
  "Corn"    = "grey20",
  "Soybean" = "grey",
  "Wheat"   = "white"
)

# Shared ggplot theme for publication formatting
pub_theme <- theme_classic(base_size = 11) +
  theme(
    axis.title = element_text(size = 12),
    axis.text = element_text(size = 10),
    axis.line = element_line(linewidth = 0.7),
    legend.position = "none"
  )

field_counts <- tibble(
  Crop = c("Corn", "Soybean", "Wheat"),
  n    = c(220, 386, 98)
)

count_label <- paste0(
  field_counts$Crop, ": n = ", field_counts$n,
  collapse = "\n"
)

# Panel A: R² distribution by crop
p_r2 <- df_long |>
  filter(Metric == "R²") |>
  ggplot(aes(x = Crop, y = Value, fill = Crop)) +
  geom_boxplot(
    linewidth = 0.6,
    color = "black",
    outlier.size = 1.5
  ) +
  scale_fill_manual(values = crop_colors) +
  scale_y_continuous(
    limits = c(0, 1),
    expand = expansion(mult = c(0, 0))
  ) +
  labs(
    y = expression(R^2),
    x = NULL
  ) +
  pub_theme

# Panel B: %MAE distribution with sample size annotations
p_mae <- df_long |>
  filter(Metric == "%MAE") |>
  ggplot(aes(x = Crop, y = Value, fill = Crop)) +
  geom_boxplot(
    linewidth = 0.6,
    color = "black",
    outlier.size = 1.5
  ) +
  scale_fill_manual(values = crop_colors) +
  scale_y_continuous(
    limits = c(0, 45),
    expand = expansion(mult = c(0, 0))
  ) +
  annotate(
    "text",
    x = Inf,
    y = Inf,
    label = count_label,
    hjust = 1.05,
    vjust = 1.1,
    size = 3.2
  ) +
  labs(
    y = "%MAE",
    x = NULL
  ) +
  pub_theme

# Combine panels using patchwork
final_plot <- p_r2 | p_mae

final_plot

# Export figure as PDF
ggsave(
  "./outputs/figures/single_year_predictions_boxplots.pdf",
  final_plot,
  width  = 6.7,
  height = 3.5,
  units  = "in"
)
