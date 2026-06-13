# ============================================================
# Figure 9: Reduced Input Variable Barplots
#
# Compares Random Forest predictive performance (R² and %MAE)
# across six predictor set configurations for three crops and
# three representative years (2019, 2023, 2024). Configurations
# range from vegetation indices only to the full predictor set.
#
# Input:  data/All Results Collection.xlsx (sheet: 2.2 Reduced # Inputs)
# Output: outputs/figures/Figure_9_reduced_inputs.pdf
# ============================================================

library(readxl)
library(dplyr)
library(tidyr)
library(ggplot2)
library(patchwork)
library(stringr)
library(readr)

setwd(dirname(dirname(dirname(rstudioapi::getActiveDocumentContext()$path))))

excel_path <- "data/All Results Collection.xlsx"
sheet_name <- "2.2 Reduced # Inputs"
raw_df <- read_excel(excel_path, sheet = sheet_name)

# Rename positional columns to match the expected structure of the Excel sheet
df <- raw_df %>%
    rename(
        Input_Variables = `Input Variables`,
        Year = Year,
        Corn_R2 = Corn,
        Corn_MAE = ...4,
        Soybean_R2 = Soybean,
        Soybean_MAE = ...6,
        Wheat_R2 = Wheat,
        Wheat_MAE = ...8
    ) %>%
    filter(!is.na(Year)) %>%
    filter(!is.na(parse_number(as.character(Year)))) %>%
    mutate(
        Year = as.character(as.integer(parse_number(as.character(Year)))),
        Input_Variables = str_squish(as.character(Input_Variables))
    )

# Assign input category labels and forward-fill across merged rows
df <- df %>%
    mutate(
        Category = case_when(
            Input_Variables == "Control" ~ "Control",
            Input_Variables == "VI Maxes" ~ "VI Maxes",
            Input_Variables == "VI Maxes + Climate" ~ "VI Maxes + Climate",
            Input_Variables == "VI Maxes + LST" ~ "VI Maxes + LST",
            Input_Variables == "VI Maxes + Soil" ~ "VI Maxes + Soil",
            Input_Variables == "VI Maxes + Combination" ~ "VI Maxes + Combination",
            TRUE ~ NA_character_
        )
    ) %>%
    fill(Category, .direction = "down") %>%
    select(-Input_Variables) %>%
    rename(Input_Variables = Category)

# Convert model result columns to numeric
df <- df %>%
    mutate(
        across(
            c(Corn_R2, Corn_MAE, Soybean_R2, Soybean_MAE, Wheat_R2, Wheat_MAE),
            ~ parse_number(as.character(.x))
        )
    )

# Reshape to long format for plotting
long_df <- df %>%
    pivot_longer(
        cols = c(Corn_R2, Corn_MAE, Soybean_R2, Soybean_MAE, Wheat_R2, Wheat_MAE),
        names_to = c("Crop", "Metric"),
        names_sep = "_",
        values_to = "Value"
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

yield_long <- yield_df %>%
    mutate(Test_Year = as.character(Test_Year)) %>%
    pivot_longer(
        cols = c(Corn, Soybean, Wheat),
        names_to = "Crop",
        values_to = "Average_Yield"
    ) %>%
    rename(Year = Test_Year)

# Normalise MAE by mean crop yield to obtain %MAE for cross-crop comparability
long_df <- long_df %>%
    left_join(yield_long, by = c("Year", "Crop")) %>%
    mutate(
        Value = ifelse(
            Metric == "MAE",
            (Value / Average_Yield) * 100,
            Value
        ),
        Metric = ifelse(Metric == "MAE", "%MAE", Metric)
    ) %>%
    select(-Average_Yield)

# Set factor order for input configurations, years, and crops
input_order <- c(
    "VI Maxes",
    "VI Maxes + Climate",
    "VI Maxes + LST",
    "VI Maxes + Soil",
    "VI Maxes + Combination",
    "Control"
)

long_df <- long_df %>%
    mutate(
        Input_Variables = factor(Input_Variables, levels = input_order),
        Year = factor(Year, levels = c("2019", "2023", "2024")),
        Crop = factor(Crop, levels = c("Corn", "Soybean", "Wheat")),
        Metric = factor(Metric, levels = c("R2", "%MAE"))
    )

# Generates a grouped bar chart for a single crop and metric combination
make_barplot <- function(data, crop_name, metric_name, panel_label, y_lab, y_limit = NULL) {
    plot_data <- data %>%
        filter(Crop == crop_name, Metric == metric_name)

    p <- ggplot(plot_data, aes(x = Input_Variables, y = Value, fill = Year)) +
        geom_col(
            position = position_dodge(width = 0.75),
            width = 0.7,
            color = "black",
            linewidth = 0.3
        ) +
        scale_fill_manual(
            values = c(
                "2019" = "white",
                "2023" = "grey70",
                "2024" = "grey20"
            ),
            drop = FALSE
        ) +
        labs(
            title = panel_label,
            x = NULL,
            y = y_lab,
            fill = NULL
        ) +
        theme_classic(base_size = 12) +
        theme(
            plot.title = element_text(face = "bold", hjust = 0.5, size = 13),
            axis.text.x = element_text(angle = 35, hjust = 1, size = 10),
            axis.text.y = element_text(size = 10),
            axis.title.y = element_text(size = 12),
            legend.position = "bottom",
            legend.key.size = unit(0.6, "cm"),
            legend.text = element_text(size = 10),
            plot.margin = margin(8, 8, 8, 8)
        )

    if (!is.null(y_limit)) {
        p <- p + coord_cartesian(ylim = y_limit)
    }

    p
}

# Assemble six-panel figure (two metrics x three crops)
p1 <- make_barplot(long_df, "Corn",    "R2",   "(a)  Corn R²",     expression(R^2), c(0, 1))
p2 <- make_barplot(long_df, "Corn",    "%MAE", "(b)  Corn %MAE",   "%MAE")
p3 <- make_barplot(long_df, "Soybean", "R2",   "(c)  Soybean R²",  expression(R^2), c(0, 1))
p4 <- make_barplot(long_df, "Soybean", "%MAE", "(d)  Soybean %MAE", "%MAE")
p5 <- make_barplot(long_df, "Wheat",   "R2",   "(e)  Wheat R²",    expression(R^2), c(0, 1))
p6 <- make_barplot(long_df, "Wheat",   "%MAE", "(f)  Wheat %MAE",  "%MAE")

fig9 <- (p1 + p2) /
    (p3 + p4) /
    (p5 + p6) +
    plot_layout(guides = "collect") &
    theme(
        legend.position = "bottom",
        legend.box = "horizontal"
    )

fig9

# Export figure as PDF
ggsave(
    filename = "./outputs/figures/Figure_9_reduced_inputs.pdf",
    plot = fig9,
    width = 9,
    height = 7.5,
    bg = "white"
)
