# Machine Learning-Based Sub-Field Crop Yield Prediction Using Satellite Remote Sensing Data

This repository contains the Google Earth Engine (GEE) and R scripts used to support the crop-yield prediction analyses described in:

> Holguin et al. Machine Learning-Based Sub-Field Crop Yield Prediction Using Satellite Remote Sensing Data.

The workflow predicts 5 m sub-field crop yield for corn, soybean, and winter wheat at the USDA Beltsville Agricultural Research Center (BARC), Maryland, using satellite-derived vegetation indices, climate variables, terrain, soil variables, and Random Forest regression. The scripts are provided as a reproducibility supplement. Some primary yield rasters and field footprint files are not stored in this repository and must be downloaded from the associated data archive after publication.

Associated data archive:

https://doi.org/10.15482/USDA.ADC/31136473

## Repository Contents

```text
.
+-- gee-code_editor-scripts/
|   +-- Make an Annual Composite Using Landsat.js
|   +-- Make an Annual Composite using Sentinel 2.js
|   +-- MakeAncillary_Precip_LST_SM.js
|   +-- RF Yield Model.js
|   +-- Unknown_Fields.js
+-- R_scripts/
|   +-- Incremental_Year_Analysis/
|   +-- Scripts_For_Figures/
|   +-- Scripts_For_LOYO_Runs/
+-- data/
|   +-- All Results Collection.xlsx
|   +-- BARC_region_shapefile/
|   +-- DEM_For_BARC_region/
|   +-- Incremental_Year_Analysis_Inputs/
|   +-- LOYO_Inputs/
|   +-- Raster and Shapefiles/
|   +-- Training_Data_extracted_from_gee/
|   +-- VI/
+-- outputs/
    +-- figures/
```

## Study Design Summary

The scripts implement the analyses described in the manuscript:

1. Create annual or reduced-season satellite vegetation-index composites.
2. Create ancillary layers for precipitation, aridity, and land-surface temperature.
3. Stack satellite, climate, terrain, and soil predictors with observed yield rasters.
4. Run Random Forest yield prediction in GEE for single-year tests.
5. Export prediction maps, training tables, observed-vs-predicted tables, reduced-input results, and variable-importance information.
6. Run R analyses for leave-one-year-out (LOYO), incremental training-size tests, reduced-input comparisons, and manuscript figures.

The manuscript uses corn, soybean, and winter wheat from 2014-2024. Winter wheat has no 2014 yield data. The seasonal windows used in the scripts are:

| Crop         | Full-season window                           | Reduced/in-season window |
| ------------ | -------------------------------------------- | ------------------------ |
| Corn         | April 1 to October 31                        | April 1 to July 31       |
| Soybean      | April 1 to November 15                       | April 1 to August 15     |
| Winter wheat | September 15 to July 1 of the following year | September 15 to April 1  |

## Software Requirements

### Google Earth Engine

The JavaScript files in `gee-code_editor-scripts/` are intended to be copied into the Google Earth Engine Code Editor:

https://code.earthengine.google.com/

Readers need a GEE account and access to the public GEE data collections used by the scripts, including Landsat Collection 2 Level 2, Harmonized Sentinel-2 Level-2A, Cloud Score+, gridMET, and POLARIS soil products.

### R

The R scripts were written for use in RStudio and use `rstudioapi` to set the working directory to the repository root based on the active script. To run them outside RStudio, replace the `setwd(dirname(dirname(dirname(rstudioapi::getActiveDocumentContext()$path))))` line with the absolute path to this repository.

Install the required R packages:

```r
install.packages(c(
  "tidyverse",
  "terra",
  "ranger",
  "readxl",
  "glue",
  "patchwork",
  "ggtext",
  "rstudioapi"
))
```

## Data Organization

The `data/` directory contains some analysis-ready files and several intentionally empty folders where readers should place files downloaded from the data archive or exported from GEE.

### Included in this repository

| Path                                                                                         | Purpose                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data/All Results Collection.xlsx`                                                           | Consolidated precomputed results used by several figure scripts. Sheets include observed yield, single-year yield, unknown fields, reduced inputs, in-season, LOYO, and incremental analyses. |
| `data/VI/VariableImportance.xlsx`                                                            | Precomputed variable-importance values for corn, soybean, and wheat.                                                                                                                          |
| `data/LOYO_Inputs/<Crop>/<Crop>_Training_Table_2014_2024.xlsx`                               | Crop-specific compiled training tables for LOYO analyses.                                                                                                                                     |
| `data/Incremental_Year_Analysis_Inputs/<Crop>/<Crop>_Training_Table_2014_2024.xlsx`          | Crop-specific compiled training tables for incremental training-size analysis.                                                                                                                |
| `data/Incremental_Year_Analysis_Inputs/incremental_loyo_training_size_results_all_crops.csv` | Precomputed incremental LOYO results.                                                                                                                                                         |
| `data/DEM_For_BARC_region/DEM_1m_BARC.tif`                                                   | 1 m DEM used for terrain derivatives.                                                                                                                                                         |
| `data/BARC_region_shapefile/`                                                                | BARC outline shapefile.                                                                                                                                                                       |

### To be populated by the user

| Path                                                       | Place these files here                                                                                                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `data/Raster and Shapefiles/_yield_raster_files/`          | Yield raster files from the associated data archive. Figure 2 expects files ending in `field2rst_kriged.tif`, arranged in any recursive subfolder structure. |
| `data/Raster and Shapefiles/_footprint_files/`             | Field footprint shapefiles or related vector files from the associated data archive. These are also uploaded to GEE as assets for model runs.                |
| `data/Training_Data_extracted_from_gee/Yearwise/`          | Year-by-year CSV training tables exported from GEE, if the reader reruns the GEE sampling workflow.                                                          |
| `data/Training_Data_extracted_from_gee/Cropwise_compiled/` | Crop-level compiled training tables assembled from yearwise GEE exports, if the reader recreates LOYO inputs manually.                                       |
| `outputs/figures/`                                         | Figure files generated by the R scripts.                                                                                                                     |

## Google Earth Engine Asset Setup

The GEE scripts use hard-coded asset paths. Before running the scripts, upload the downloaded archive files to an Earth Engine asset tree and either reproduce the same structure or edit the paths at the top of each script.

The scripts currently reference this project-style structure:

```text
projects/holguin-et-al/assets/
+-- barc_outline_for_cropping
+-- DEM_1m_BARC
+-- 1_footprint_files/
|   +-- footprint_<Crop>_<Year>
+-- 2_yield_raster_files/
|   +-- <Crop>_<Year>_yield_raster
+-- 3_AOI_Files/
|   +-- <Crop>_<Year>_AOI
+-- AncillaryData/
|   +-- <Year>_Precip_GrowSeason_BARC_<Crop>_<Time>
|   +-- <Year>_Aridity_GrowSeason_BARC_<Crop>_<Time>
|   +-- <Year>_LST_median_Growing_BARC_<Crop>_<Time>
|   +-- <Year>_LST_range_Growing_BARC_<Crop>_<Time>
+-- images/
    +-- <Year>_<BandNumber>_Ann_maskCloudsBARC_<Crop>_<Time>
```

In the scripts, crop values are generally written as `_Corn`, `_Soybean`, or `_Wheat`, while some raster names use `Corn`, `Soybean`, or `Wheat` without the leading underscore. Check each input block carefully before running a task.

## Running the GEE Workflow

Run the GEE scripts in this order for each crop and year.

### 1. Create vegetation-index composites

Use one of the following scripts depending on year and sensor:

| Script                                                                 | Intended years                          |
| ---------------------------------------------------------------------- | --------------------------------------- |
| `gee-code_editor-scripts/Make an Annual Composite Using Landsat.js`    | Corn/soybean 2014-2018; wheat 2015-2019 |
| `gee-code_editor-scripts/Make an Annual Composite using Sentinel 2.js` | Corn/soybean 2019-2024; wheat 2020-2024 |

At the top of the script, edit the crop, time window, start year, end year, composite start date, composite end date, asset ID, description, and band number values. The comments in the scripts mark the fields to change.

Outputs:

- vegetation-index composites exported to GEE assets under `images/`
- optional Google Drive exports if `exportToDrive` is enabled

The composites include NDVI, EVI, GI, NDWI, Tr_SWIR1, and Tr_SWIR2, summarized as annual mean, max, and range.

### 2. Create ancillary climate and LST layers

Run:

```text
gee-code_editor-scripts/MakeAncillary_Precip_LST_SM.js
```

Edit the input block for crop, year, field footprint, time window, and date ranges. This script creates:

- seasonal precipitation from gridMET
- aridity as precipitation divided by grass reference evapotranspiration
- LST median from Landsat 8 or Landsat 9 thermal data
- LST range from Landsat 8 or Landsat 9 thermal data

Outputs are exported to GEE assets under `AncillaryData/` unless Drive export flags are enabled.

### 3. Run the mixed train-test Random Forest model

Run:

```text
gee-code_editor-scripts/RF Yield Model.js
```

This is the main single-year Random Forest regression workflow. It:

- loads the observed yield raster
- loads the annual or reduced-season composite
- loads ancillary, POLARIS soil, slope, and aspect predictors
- samples yield pixels
- splits sample points 70/30 into training and validation sets
- trains a 150-tree Random Forest regression model
- exports training data, predicted yield maps, observed-vs-predicted validation samples, and variable-importance charts

Typical Drive outputs:

```text
Training_Data_<Crop>_<Year>_<Time>.csv
Predicted_Yield_Map_<Crop>_<Year>_<Time>.tif
Pred_vs_Obs_<Crop>_<Year>_<Time>.csv
```

For in-season tests, set `time = '_Reduced'` and use composites/ancillary layers generated with the reduced date window.

### 4. Run the unknown-fields model

Run:

```text
gee-code_editor-scripts/Unknown_Fields.js
```

This script evaluates spatial extrapolation to fields withheld from training. It:

- splits field polygons into 60% training fields and 40% validation fields using a fixed random seed
- samples up to 2100 training pixels from training fields
- samples up to 900 validation pixels from held-out fields
- trains a 150-tree Random Forest regression model
- exports the training table and predicted yield map
- computes validation MAE and correlation-based R2 on the held-out fields

This corresponds to the manuscript's "unknown fields" or spatially separated evaluation.

## Preparing Tables Exported from GEE

For readers recreating the full analysis from scratch:

1. Download the GEE table exports from Google Drive.
2. Place yearwise CSVs in `data/Training_Data_extracted_from_gee/Yearwise/`.
3. Compile the yearly tables into one table per crop.
4. Save the cropwise compiled tables in `data/Training_Data_extracted_from_gee/Cropwise_compiled/`.
5. Convert or copy the final cropwise tables into:
   - `data/LOYO_Inputs/<Crop>/<Crop>_Training_Table_2014_2024.xlsx`
   - `data/Incremental_Year_Analysis_Inputs/<Crop>/<Crop>_Training_Table_2014_2024.xlsx`

The repository already includes the cropwise Excel inputs used by the R LOYO and incremental scripts, so this compilation step is only required if rerunning the GEE extraction workflow.

## Running the R Analyses

Open the repository folder as an RStudio project or set the working directory to the repository root. Then run the scripts below.

### LOYO cross-validation

```text
R_scripts/Scripts_For_LOYO_Runs/4_1 LOYO.R
```

Default input:

```text
data/LOYO_Inputs/Corn/Corn_Training_Table_2014_2024.xlsx
```

To run soybean or wheat, edit the `excel_file` line near the top of the script. Outputs are written to:

```text
outputs/loyo_predictions.csv
outputs/loyo_yearly_metrics.csv
outputs/loyo_metrics_with_overall.csv
```

### Incremental LOYO training-size analysis

```text
R_scripts/Incremental_Year_Analysis/Incremental_Year_Analysis.R
```

Inputs:

```text
data/Incremental_Year_Analysis_Inputs/Corn/Corn_Training_Table_2014_2024.xlsx
data/Incremental_Year_Analysis_Inputs/Soybean/Soybean_Training_Table_2014_2024.xlsx
data/Incremental_Year_Analysis_Inputs/Wheat/Wheat_Training_Table_2014_2024.xlsx
```

Outputs:

```text
outputs/incremental_loyo_training_size_results_all_crops.csv
outputs/incremental_loyo_training_size_predictions_all_crops.csv
```

## Recreating Manuscript Figures

The figure scripts are in `R_scripts/Scripts_For_Figures/`.

| Script                                                       | Input                                                                                                                    | Output                                                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `Figure 2 - Crop Yield Over Time.R`                          | `data/Raster and Shapefiles/_yield_raster_files/**/*field2rst_kriged.tif`                                                | `outputs/figures/Figure_2_Crop_Yield_Over_Time.png`                          |
| `Boxplot Style Results.R`                                    | `data/All Results Collection.xlsx`, sheet `3.2 LOYO` by default                                                          | `outputs/figures/single_year_predictions_boxplots.pdf`                       |
| `Figure 8_Variable Importance Figure.R`                      | `data/VI/VariableImportance.xlsx`                                                                                        | Displays the assembled figure in the RStudio viewer; save manually if needed |
| `Figure 9_Reduced Inputs Barplot.R`                          | `data/All Results Collection.xlsx`, sheet `2.2 Reduced # Inputs`                                                         | `outputs/figures/Figure_9_reduced_inputs.pdf`                                |
| `Figure 11_Incremental training size sensitivity analysis.R` | `data/All Results Collection.xlsx`, sheet `3.3 Incremental`                                                              | `outputs/figures/incremental_loyo_training_size_summary.pdf`                 |
| `Figure 12_Comparison_plot_for_multiple_methodologies.R`     | Consolidated results workbook with sheets `1.1 Single Crop Yield`, `1.2 Unknown Fields`, `3.1 In-Season`, and `3.2 LOYO` | `outputs/figures/multi_sheet_comparison.pdf`                                 |

Important path note: `Figure 12_Comparison_plot_for_multiple_methodologies.R` currently points to `data/LOYO_Inputs/All Results DO NOT DELETE.xlsx`, while this repository includes the consolidated workbook as `data/All Results Collection.xlsx`. To run Figure 12 with the included workbook, update the `excel_path` line in that script or place a copy of the workbook at the expected path.

Figure 9 compares reduced predictor sets for 2019, 2023, and 2024 across corn, soybean, and wheat. It converts MAE to percent MAE using the crop-year average yield table embedded in the script, then plots R2 and percent MAE for VI maxes alone, VI maxes plus climate, VI maxes plus LST, VI maxes plus soil, VI maxes plus a mixed combination, and the full-input control.

## Recommended Reproduction Order

Readers who want to reproduce all outputs from the raw archive data should use this order:

1. Download the associated data archive from the DOI listed above.
2. Copy yield rasters into `data/Raster and Shapefiles/_yield_raster_files/`.
3. Copy field footprint shapefiles into `data/Raster and Shapefiles/_footprint_files/`.
4. Upload the yield rasters, field footprints, BARC outline, and DEM to GEE assets.
5. Run the Landsat and Sentinel-2 composite scripts for the required crop-year combinations.
6. Run the ancillary precipitation, aridity, and LST script for the same crop-year combinations.
7. Run `RF Yield Model.js` for mixed train-test, reduced/in-season, and variable-importance outputs.
8. Run `Unknown_Fields.js` for spatially withheld field tests.
9. Download GEE exports and place/compile them under `data/Training_Data_extracted_from_gee/`.
10. Record or compile reduced-input, in-season, unknown-field, and LOYO summary metrics in `data/All Results Collection.xlsx` if rebuilding the consolidated workbook.
11. Use the compiled cropwise training tables in `data/LOYO_Inputs/` and `data/Incremental_Year_Analysis_Inputs/`.
12. Run the R LOYO and incremental analysis scripts.
13. Run the figure scripts to recreate manuscript figures.

Readers who only want to recreate the R-side analyses and figures can use the precomputed files already included in `data/LOYO_Inputs/`, `data/Incremental_Year_Analysis_Inputs/`, `data/VI/`, and `data/All Results Collection.xlsx`. Figure 2 still requires the yield rasters from the associated archive.

## Notes on Outputs and Units

- Yield values are stored in the scripts as the `b1` raster band from the yield rasters.
- The Random Forest models use 150 trees.
- Reported R2 is the squared Pearson correlation between observed and predicted yield.
- MAE is reported in yield units; figure scripts often convert MAE to percent MAE by dividing by mean observed crop yield.
- The GEE scripts use fixed random seeds where specified for reproducible sampling and field splits.

## Citation

When using this repository, cite the associated manuscript and data archive:

Holguin et al. Machine Learning-Based Sub-Field Crop Yield Prediction Using Satellite Remote Sensing Data.

## Data archive

All files are freely available at the National Agricultural
Library [https://doi.org/10.15482/USDA.ADC/31136473](https://doi.org/10.15482/USDA.ADC/31136473)
(this data archive and link are embargoed until publication of the manuscript).
