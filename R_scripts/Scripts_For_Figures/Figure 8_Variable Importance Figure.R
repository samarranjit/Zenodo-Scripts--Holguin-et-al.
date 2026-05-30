# ============================================================
# Variable Importance Figure
#
# Produces a three-panel bar chart showing Random Forest variable
# importance (%) for Corn, Soybean, and Wheat. Variables are
# ordered by cumulative importance and coloured by predictor
# category (Vegetation Index, Climate, Soil, Geographical).
# Bars are further stratified by three representative years
# spanning low, average, and high yield conditions.
#
# Input:  data/VI/VariableImportance.xlsx
# Output: displayed in the IDE viewer (save manually as needed)
# ============================================================

library(tidyverse)
library(readxl)
library(patchwork)
library(ggtext)

setwd(dirname(dirname(dirname(rstudioapi::getActiveDocumentContext()$path))))

file_path <- "data/VI/VariableImportance.xlsx"

# Reads and reshapes variable importance data for a single crop sheet
read_crop <- function(sheet_name) {
  data <- read_excel(file_path, sheet = sheet_name)

  data_totals <- data |>
    select(Variable, Total, Category)

  data_long <- data |>
    select(Variable, `2024`, `2023`, `2019`) |>
    rename(
      low_2024  = `2024`,
      high_2023 = `2023`,
      avg_2019  = `2019`
    ) |>
    pivot_longer(
      cols = c(low_2024, avg_2019, high_2023),
      names_to = "Year",
      values_to = "Importance"
    ) |>
    mutate(
      Year = factor(
        Year,
        levels = c("low_2024", "avg_2019", "high_2023"),
        labels = c("2024 (low yield)", "2019 (avg yield)", "2023 (high yield)")
      ),
      Crop = sheet_name
    )

  dplyr::left_join(data_long, data_totals, by = "Variable")
}

# Load and combine variable importance data across all crops
all_data <- bind_rows(
  read_crop("Corn"),
  read_crop("Soybean"),
  read_crop("Wheat")
)

# Standardise category labels to a canonical set
all_data <- all_data |>
  mutate(
    Category = trimws(Category),
    Category = case_when(
      Category %in% c("VI", "vi") ~ "VI",
      Category %in% c("Climate", "CLIMATE") ~ "Climate",
      Category %in% c("Soil", "SOIL") ~ "Soil",
      Category %in% c("Physical", "PHYSICAL") ~ "Geographical",
      TRUE ~ Category
    ),
    Importance = if_else(is.na(Importance), 0, Importance),
    Category = factor(
      Category,
      levels = c("VI", "Climate", "Soil", "Geographical")
    )
  )

# Colour palette mapped to predictor categories
category_colors <- c(
  "VI"           = "#4CAF50",
  "Climate"      = "#2196F3",
  "Soil"         = "#8D6E63",
  "Geographical" = "#D32F2F"
)

# Construct HTML-formatted axis labels coloured by predictor category
all_data <- all_data |>
  mutate(
    Variable_lab = paste0(
      "<span style='color:",
      category_colors[Category],
      "'>", Variable, "</span>"
    )
  )

# Generates a variable importance bar chart for a single crop
plot_crop <- function(crop_name, panel_label) {
  crop_data <- dplyr::filter(all_data, Crop == crop_name)

  # Order variables by cumulative importance (descending)
  crop_data <- crop_data |>
    mutate(
      Variable_ordered = fct_rev(fct_reorder(Variable, Total))
    )

  # Derive one row per category for the Category colour legend
  legend_data <- crop_data |>
    distinct(Category)

  ggplot(
    crop_data,
    aes(
      x = Variable_ordered,
      y = Importance
    )
  ) +
    geom_col(
      aes(fill = Year),
      position = position_dodge(width = 0.7),
      width = 0.65,
      colour = "black",
      linewidth = 0.3,
      show.legend = TRUE
    ) +
    # Invisible points used to add the Category colour legend
    geom_point(
      data = legend_data,
      aes(
        x = 0,
        y = 0,
        colour = Category
      ),
      inherit.aes = FALSE,
      alpha = 0
    ) +
    scale_x_discrete(
      labels = function(x) {
        idx <- match(x, crop_data$Variable_ordered)
        crop_data$Variable_lab[idx]
      }
    ) +
    scale_y_continuous(
      limits = c(0, 9),
      expand = expansion(mult = c(0, 0.05))
    ) +
    scale_fill_manual(
      name = "Year",
      values = c(
        "2024 (low yield)" = "#d9d9d9",
        "2019 (avg yield)" = "#7f7f7f",
        "2023 (high yield)" = "#000000"
      )
    ) +
    scale_colour_manual(
      name   = "Category",
      values = category_colors
    ) +
    guides(
      fill = guide_legend(order = 1),
      colour = guide_legend(
        order = 2,
        override.aes = list(
          shape = 15,
          size  = 4,
          fill  = NA
        )
      )
    ) +
    labs(
      x = NULL,
      y = "% Variable importance",
      title = crop_name
    ) +
    annotate(
      "text",
      x = Inf, y = Inf,
      label = panel_label,
      hjust = 1.1, vjust = 1.5,
      size = 5,
      fontface = "bold"
    ) +
    theme_bw(base_size = 11) +
    theme(
      axis.text.x = element_markdown(angle = 45, hjust = 1),
      panel.grid.major.x = element_blank(),
      panel.grid.minor = element_blank(),
      plot.title = element_text(face = "bold"),
      legend.title = element_text(face = "bold")
    )
}

# Assemble three-panel figure and collect shared legend
final_figure <-
  plot_crop("Corn", "(a)") /
  plot_crop("Soybean", "(b)") /
  plot_crop("Wheat", "(c)") +
  plot_layout(guides = "collect")

final_figure <- final_figure &
  theme(
    legend.position = "bottom",
    legend.box = "vertical"
  )

final_figure
