# ============================================================
# Figure 2: Observed Crop Yield Over Time
#
# Extracts per-field mean yields from kriged raster files and
# produces a grouped boxplot showing the distribution of observed
# yields by crop and year (2014–2024). Field counts per crop
# and year are annotated below the plot.
#
# Input:  data/Raster and Shapefiles/_yield_raster_files/**/*field2rst_kriged.tif
# Output: outputs/figures/Figure_2_Crop_Yield_Over_Time.png
# ============================================================

library(terra)
library(tidyverse)

setwd(dirname(dirname(dirname(rstudioapi::getActiveDocumentContext()$path))))

yield_raster_dir <- "data/Raster and Shapefiles/_yield_raster_files"

tif_files <- list.files(
  path = yield_raster_dir,
  pattern = "field2rst_kriged\\.tif$",
  recursive = TRUE,
  full.names = TRUE
)

# Computes the spatial mean yield from a single raster file
extract_field_mean <- function(tif_path) {
  r <- rast(tif_path)
  tibble(
    mean_yield = global(r, fun = "mean", na.rm = TRUE)[1, 1]
  )
}

# Number of fields per crop and year, used for sample size annotations
field_counts <- tribble(
  ~Year, ~Corn, ~Soybean, ~Wheat,
  2014, 10, 17, 0,
  2015, 24, 36, 4,
  2016, 29, 29, 11,
  2017, 20, 31, 10,
  2018, 8, 42, 9,
  2019, 24, 59, 8,
  2020, 23, 51, 15,
  2021, 27, 36, 21,
  2022, 16, 31, 10,
  2023, 26, 24, 9,
  2024, 13, 30, 9
) |>
  pivot_longer(-Year, names_to = "Crop", values_to = "n") |>
  mutate(
    Crop = factor(Crop, levels = c("Corn", "Soybean", "Wheat")),
    Year = factor(Year)
  )

# Extracts crop type and year from the file path
parse_metadata <- function(path) {
  year <- str_extract(path, "20\\d{2}")

  crop <- case_when(
    str_detect(path, regex("corn", ignore_case = TRUE)) ~ "Corn",
    str_detect(path, regex("soy", ignore_case = TRUE)) ~ "Soybean",
    str_detect(path, regex("wheat", ignore_case = TRUE)) ~ "Wheat",
    TRUE ~ NA_character_
  )

  tibble(
    Year = as.integer(year),
    Crop = crop
  )
}

# Build a tidy data frame of per-field mean yields with crop and year metadata
field_yield_df <- map_dfr(tif_files, function(f) {
  meta <- parse_metadata(f)
  stats <- extract_field_mean(f)

  bind_cols(meta, stats) |>
    mutate(file = f)
})

field_yield_df <- field_yield_df |>
  filter(!is.na(Crop), !is.na(Year), !is.na(mean_yield)) |>
  mutate(
    Crop = factor(Crop, levels = c("Corn", "Soybean", "Wheat")),
    Year = factor(Year)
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
    axis.text = element_text(size = 9),
    axis.line = element_line(linewidth = 0.7),
    legend.position = "top",
    legend.title = element_blank()
  )

# Grouped boxplot of per-field mean yield by year and crop
p_field_yield <- ggplot(
  field_yield_df,
  aes(x = Year, y = mean_yield, fill = Crop)
) +
  geom_boxplot(
    position = position_dodge(width = 0.8),
    linewidth = 0.6,
    color = "black",
    outlier.size = 1.2
  ) +
  scale_fill_manual(values = crop_colors) +
  labs(
    x = "Year",
    y = expression("Observed yield (bu/ha)")
  ) +
  pub_theme

# Position field count annotations below the plot area
y_min <- min(field_yield_df$mean_yield, na.rm = TRUE)
y_base <- y_min - 0.05 * diff(range(field_yield_df$mean_yield))

field_counts2 <- field_counts |>
  group_by(Year) |>
  arrange(Crop) |>
  mutate(y_offset = row_number())

p_field_yield <- p_field_yield +
  geom_text(
    data = field_counts2,
    aes(
      x = Year,
      y = y_base - 0.03 * y_offset * diff(range(field_yield_df$mean_yield)),
      label = paste0(substr(Crop, 1, 1), " n= ", n)
    ),
    size = 2.8
  ) +
  coord_cartesian(clip = "off") +
  theme(
    plot.margin = margin(5.5, 5.5, 25, 5.5)
  )

p_field_yield

# Export figure as PNG
ggsave(
  filename = "./outputs/figures/Figure_2_Crop_Yield_Over_Time.png",
  plot = p_field_yield,
  width = 6.5,
  height = 4,
  dpi = 300
)
