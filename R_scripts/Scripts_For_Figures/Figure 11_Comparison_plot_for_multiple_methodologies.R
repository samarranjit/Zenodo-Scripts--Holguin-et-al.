# ============================================================
# Figure 11: Cross-Methodology Performance Comparison
#
# Produces a two-panel boxplot comparing R² and %MAE across
# four experimental scenarios: Mixed Train-Test, In-Season,
# Unknown Fields, and LOYO. Each scenario is read from a
# separate sheet of the consolidated results workbook.
#
# Input:  data/All Results Collection.xlsx
#         (sheets: 1.1 Single Crop Yield, 1.2 Unknown Fields,
#          3.1 In-Season, 3.2 LOYO)
# Output: outputs/figures/multi_sheet_comparison.pdf
# ============================================================

library(tidyverse)
library(patchwork)
library(readxl)

setwd(dirname(dirname(dirname(rstudioapi::getActiveDocumentContext()$path))))

excel_path <- "data/All Results Collection.xlsx"

sheets <- c(
  "1.1 Single Crop Yield",
  "1.2 Unknown Fields",
  "3.1 In-Season",
  "3.2 LOYO"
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

yield_long <- yield_df |>
  pivot_longer(
    cols = -Year,
    names_to = "Crop",
    values_to = "Yield"
  )

# Load and reshape performance data from all experimental scenarios
all_data <- map_df(sheets, function(sheet_name) {
  df <- read_excel(excel_path, sheet = sheet_name)

  names(df) <- names(df) |>
    str_replace_all("R²", "R2") |>
    str_replace_all("\\s+", " ")

  df <- df |>
    mutate(across(-Year, ~ na_if(as.character(.), "-"))) |>
    mutate(across(-Year, as.numeric))

  df |>
    pivot_longer(
      cols = -Year,
      names_to = c("Crop", "Metric"),
      names_sep = " ",
      values_to = "Value"
    ) |>
    mutate(
      Crop = factor(Crop, levels = c("Corn", "Soybean", "Wheat")),
      Metric = recode(Metric, "R2" = "R²", "MAE" = "MAE"),
      Sheet = sheet_name
    )
})

# Normalise MAE by mean yield to obtain %MAE for cross-crop comparability
all_data <- all_data |>
  left_join(yield_long, by = c("Year", "Crop")) |>
  mutate(
    Value = if_else(
      Metric == "MAE",
      (Value / Yield) * 100,
      Value
    ),
    Metric = recode(Metric, "MAE" = "%MAE")
  )

# Recode and order scenario labels for display
all_data$Sheet <- recode(all_data$Sheet,
  "1.1 Single Crop Yield" = "Mixed Train-Test",
  "1.2 Unknown Fields"    = "Unknown Fields",
  "3.1 In-Season"         = "In-Season",
  "3.2 LOYO"              = "LOYO"
)

all_data$Sheet <- factor(
  all_data$Sheet,
  levels = c("Mixed Train-Test", "In-Season", "Unknown Fields", "LOYO")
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

# Panel A: R² distribution by crop and experimental scenario
p_r2 <- all_data |>
  filter(Metric == "R²") |>
  ggplot(aes(x = Crop, y = Value, fill = Crop)) +
  geom_boxplot(linewidth = 0.6, color = "black", outlier.size = 1.5) +
  scale_fill_manual(values = crop_colors) +
  scale_y_continuous(
    limits = c(0, 1),
    expand = expansion(mult = c(0, 0))
  ) +
  facet_wrap(~Sheet, nrow = 1) +
  labs(y = expression(R^2), x = NULL) +
  pub_theme

# Panel B: %MAE distribution by crop and experimental scenario
p_mae <- all_data |>
  filter(Metric == "%MAE") |>
  ggplot(aes(x = Crop, y = Value, fill = Crop)) +
  geom_boxplot(linewidth = 0.6, color = "black", outlier.size = 1.5) +
  scale_fill_manual(values = crop_colors) +
  scale_y_continuous(
    limits = c(0, 45),
    expand = expansion(mult = c(0, 0))
  ) +
  facet_wrap(~Sheet, nrow = 1) +
  labs(y = "%MAE", x = NULL) +
  pub_theme

# Assemble multi-panel figure
final_plot <- p_r2 / p_mae

final_plot

# Export figure as PDF
ggsave(
  "./outputs/figures/multi_sheet_comparison.pdf",
  final_plot,
  width  = 10,
  height = 6,
  units  = "in"
)
