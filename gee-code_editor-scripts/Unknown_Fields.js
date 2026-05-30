// INPUTS
var year = 2014; // (1)
var annual = 18; // (2)
var year_s = year.toString();
var crop = 'Soybean'; // (3) _Corn, _Soybean, _Wheat
var crop2 = '_' + crop;             
var time = '_Annual'; // (4) _Annual, _Reduced
print('Year/Crop/Time:', year, crop, time);

// Yield raster (target)
var yieldRaster = ee.Image("projects/holguin-et-al/assets/2_yield_raster_files/" + crop + '_' + year_s + "_yield_raster")
  .select("b1")
  .toFloat();
var region = yieldRaster.geometry();

// Vector boundary (for clipping/region)
var fields = ee.FeatureCollection('projects/holguin-et-al/assets/3_AOI_Files/' + crop + '_' + year_s + '_AOI');
var setExtent = ee.FeatureCollection("projects/holguin-et-al/assets/1_footprint_files/footprint" + crop2 + "_" + year_s);
Map.addLayer(fields, {color: 'blue'}, 'Field Boundaries');

// Data folders
var ancillaryFolder = 'projects/holguin-et-al/assets/AncillaryData/';
var imageFolder     = 'projects/holguin-et-al/assets/images/';
var annualSuffix    = '_maskCloudsBARC' + crop2 + time;

// Exports
var classificationDescription = '_RandomForest_map';
var maxPixels = 1e13;

// ANCILLARY / SOIL / TERRAIN
// Soil (Polaris) — rename to consistent band names
var polaris_theta_s = ee.ImageCollection('projects/sat-io/open-datasets/polaris/theta_s_mean')
  .reduce(ee.Reducer.median())
  .clip(setExtent)
  .rename('theta_s')
  .toFloat();

var polaris_clay_mean = ee.ImageCollection('projects/sat-io/open-datasets/polaris/clay_mean')
  .reduce(ee.Reducer.median())
  .clip(setExtent)
  .rename('clay_%')
  .toFloat();

var polaris_ksat = ee.ImageCollection('projects/sat-io/open-datasets/polaris/ksat_mean')
  .reduce(ee.Reducer.median())
  .clip(setExtent)
  .rename('ksat')
  .toFloat();

// DEM → slope & aspect
var DEM = ee.Image('projects/holguin-et-al/assets/DEM_1m_BARC').clip(setExtent);
var terrain = ee.Terrain.products(DEM);
var slope   = terrain.select('slope').toFloat();  // name = 'slope'
var aspect  = terrain.select('aspect').toFloat(); // name = 'aspect'

// Climate/thermal assets (rename to consistent names used in manuscripts)
var aridity      = ee.Image(ancillaryFolder + year + '_Aridity_GrowSeason_BARC' + crop2 + time).toFloat().rename('aridity');
var precipGrow   = ee.Image(ancillaryFolder + year + '_Precip_GrowSeason_BARC' + crop2 + time).toFloat().rename('pr_ann'); // total/seasonal precip
var LSTmedian    = ee.Image(ancillaryFolder + year + '_LST_median_Growing_BARC' + crop2 + time).toFloat().rename('LST_100m_median');
var LSTrange     = ee.Image(ancillaryFolder + year + '_LST_range_Growing_BARC' + crop2 + time).toFloat().rename('LST_100m_range');

// SATELLITE COMPOSITES (ANNUAL) + BAND NAMES
// Year suffix 
var annual = annual;

// Annual band names expected in the image
var bandsAnn = [
  // means
  'NDVI_Annual_mean', 'EVI_Annual_mean', 'GI_Annual_mean', 'NDWI_Annual_mean',
  'Tr_SWIR1_Annual_mean', 'Tr_SWIR2_Annual_mean',

  // ranges
  'NDVI_Annual_range', 'EVI_Annual_range', 'GI_Annual_range', 'NDWI_Annual_range',
  'Tr_SWIR1_Annual_range', 'Tr_SWIR2_Annual_range',

  // max
  'NDVI_Annual_max', 'EVI_Annual_max', 'GI_Annual_max', 'NDWI_Annual_max',
  'Tr_SWIR1_Annual_max', 'Tr_SWIR2_Annual_max'
];


// Additional ancillary variable names we just set
var ancillaryNames = ['pr_ann', 'aridity', 'LST_100m_median', 'LST_100m_range', 'theta_s', 'clay_%', 'ksat', 'slope', 'aspect'];

// Load the composite and select/clip only the annual bands declared above
var imgAnnual = ee.Image(imageFolder + year + "_" + annual + '_Ann' + annualSuffix);
var imgAnnualSelected = imgAnnual.select(bandsAnn).toFloat().clip(setExtent);

// Build predictor image (stack)
var predictorsImage = ee.Image.cat(
  imgAnnualSelected,
  precipGrow, aridity, LSTmedian, LSTrange,
  polaris_theta_s, polaris_clay_mean, polaris_ksat,
  slope, aspect
).clip(setExtent);

// Final list of predictors (explicit to avoid accidental properties)
var predictorsList = ee.List(bandsAnn).cat(ancillaryNames);
print('Predictor band names:', predictorsList);
print('Predictor image:', predictorsImage);

// SAMPLE POINTS + TRUE HOLD-OUT SPLIT (BY FIELD)
// Add reproducible random column to fields and split 60/40
// --- Deterministic 60/40 split by sorted random ---
var withRandom = fields.randomColumn('rand', 42);  // fixed seed for reproducibility
var sorted = withRandom.sort('rand');              // sort by rand (ascending)

// number of features and nTrain (server-side ee.Number)
var total = sorted.size();
var nTrain = total.multiply(0.6).toInt(); // 60% of total (rounded down)

// Convert to a server-side list and slice by indices
var sortedList = sorted.toList(total);               // ee.List of features
var trainList  = sortedList.slice(0, nTrain);        // first nTrain features
var valList    = sortedList.slice(nTrain, total);    // remaining features

// Convert slices back to FeatureCollections
var trainFields = ee.FeatureCollection(trainList);
var valFields   = ee.FeatureCollection(valList);

// Safety: if valFields is empty (very small collections), force one over
var valCount = valFields.size();
valFields = ee.FeatureCollection(ee.Algorithms.If(
  valCount.eq(0),
  trainFields.sort('rand', false).limit(1),  // pick the highest-rand feature
  valFields
));
trainFields = ee.FeatureCollection(ee.Algorithms.If(
  valCount.eq(0),
  trainFields.sort('rand').limit(trainFields.size().subtract(1)),
  trainFields
));

// Print and visualize
print('Total fields:', total);
print('Training fields (count):', trainFields.size());
print('Validation fields (count):', valFields.size());
Map.addLayer(trainFields, {color: 'green'}, 'Training Fields');
Map.addLayer(valFields, {color: 'red'}, 'Validation Fields');

// Add a random column for reproducibility
var trainingDataRaw = yieldRaster.addBands(predictorsImage).sampleRegions({
  collection: trainFields,
  properties: ['name'],
  scale: 5,
  geometries: true
})
.randomColumn('rand', 42)   // fixed seed for reproducibility
.sort('rand')               // sort by the random values
.limit(2100);               // take first 3000

Map.addLayer(trainingDataRaw);


var validationDataRaw = yieldRaster.addBands(predictorsImage).sampleRegions({
  collection: valFields,
  properties: ['name'],
  scale: 5,
  geometries: true
})
.randomColumn('rand', 42)
.sort('rand')
.limit(900);




// Filter out null rows
var trainingData = trainingDataRaw.filter(ee.Filter.notNull(predictorsList.add('b1')));
var validationData = validationDataRaw.filter(ee.Filter.notNull(predictorsList.add('b1')));

print('Training rows (valid):', trainingData.size());
print('Validation rows (valid):', validationData.size());

// Optional: export training table
Export.table.toDrive({
  collection: trainingData,
  description: 'Training_Data' + crop2 + '_' + year + time,
  fileFormat: 'CSV'
});

// TRAIN RF MODEL
var nTrees = 150;
var rfModel = ee.Classifier.smileRandomForest({
  numberOfTrees: nTrees
}).setOutputMode('REGRESSION')
  .train({
    features: trainingData,
    classProperty: 'b1',
    inputProperties: predictorsList
  });

// MAP PREDICTIONS
var predictedYield = predictorsImage.classify(rfModel).rename('Predicted_Yield');

// Visualization — adjust for crop if you want different ranges
var viz = {min: 20, max: 230, palette: ['blue', 'yellow', 'red']};
Map.addLayer(yieldRaster, viz, 'Observed Yield');
Map.addLayer(predictedYield, viz, 'Predicted Yield');
Map.centerObject(setExtent, 14);

// Export the prediction map
Export.image.toDrive({
  image: predictedYield,
  description: 'Predicted_Yield_Map' + crop2 + '_' + year + time,
  scale: 5,
  region: region,
  maxPixels: maxPixels,
  fileFormat: 'GeoTIFF'
});

// TRUE VALIDATION (UNSEEN POINTS ONLY)

// Classify validation rows (points that were not used for training)
var validated = validationData.classify(rfModel);

// Compute errors per-point
var withErrors = validated.map(function(f) {
  var actual = ee.Number(f.get('b1'));
  var pred   = ee.Number(f.get('classification'));
  var err    = pred.subtract(actual);
  var fieldName = f.get('name');  // field identifier from AOI shapefile
  return f.set({
    'Field_Name': fieldName,
    'Predicted_Yield': pred,
    'Observed_Yield':  actual,
    'error': err,
    'sq_error': err.pow(2),
    'abs_error': err.abs()
  });
});


// Metrics (RMSE, MAE)
var mse  = ee.Number(withErrors.aggregate_mean('sq_error'));
var rmse = mse.sqrt();
var mae  = ee.Number(withErrors.aggregate_mean('abs_error'));

// NEW R² BASED ON CORRELATION ---
var r2_corr = ee.Number(
  withErrors.reduceColumns({
    reducer: ee.Reducer.pearsonsCorrelation(),
    selectors: ['Observed_Yield', 'Predicted_Yield']
  }).get('correlation')
).pow(2);

// Print validation metrics
print('Validation metrics (' + year + ', ' + crop2 + annual + '):',
      'MAE:', mae, 'R² (corr):', r2_corr);

// Scatterplot (true validation only)
var scatterplot = ui.Chart.feature.byFeature(withErrors, 'Observed_Yield', 'Predicted_Yield')
  .setChartType('ScatterChart')
  .setOptions({
    title: 'Observed vs Predicted Yield (Validation Only)',
    hAxis: {title: 'Observed Yield (b1)'},
    vAxis: {title: 'Predicted Yield'},
    pointSize: 1,
    trendlines: {0: {showR2: true, visibleInLegend: true}} // optional trendline
  });
print(scatterplot);

// Export validation points with predictions/errors
Export.table.toDrive({
  collection: withErrors,
  description: 'ValidationResults_' + crop2 + '_' + year + time,
  fileFormat: 'CSV'
});

// VARIABLE IMPORTANCE (Normalized %)
var explanation = rfModel.explain();
var importance  = ee.Dictionary(explanation.get('importance'));

var totalImportance = ee.Number(
  ee.List(importance.values()).reduce(ee.Reducer.sum())
);

var importancePct = importance.map(function(k, v) {
  return ee.Number(v).divide(totalImportance).multiply(100);
});

// Display chart
var importanceFeature = ee.Feature(null, importancePct);
var impChart = ui.Chart.feature.byProperty(importanceFeature)
  .setChartType('ColumnChart')
  .setOptions({
    title: 'Random Forest Variable Importance (%)',
    legend: {position: 'none'},
    hAxis: {title: 'Predictors'},
    vAxis: {title: 'Importance (%)'}
  });
print(impChart);

// Export importance as table
var importanceTable = ee.FeatureCollection([
  ee.Feature(null, importancePct)
]);
Export.table.toDrive({
  collection: importanceTable,
  description: 'VariableImportance_' + crop2 + '_' + year + time,
  fileFormat: 'CSV'
});
