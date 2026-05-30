// 7 changes to make; Follow (1) - (7) in order, then run the whole script to generate training data and the model. 

// Set annual dates
var year = 2014; //(1) Choose the Year
var crop = '_Corn'; //(2) _Corn, _Soybean, _Wheat
var time = '_Annual'; //(3) _Annual, _Reduced

print(year, crop, time);

// Add in the annual yield raster
var yieldRaster = ee.Image("projects/holguin-et-al/assets/2_yield_raster_files/Corn_2014_yield_raster").select("b1"); //(4)
var crop_yield = yieldRaster;
print(yieldRaster, "Yield Raster");

//  Define the region of interest (modify as needed)
var region = yieldRaster.geometry();

var setExtent = ee.FeatureCollection('projects/holguin-et-al/assets/1_footprint_files/footprint_Corn_2014'); //(5)
Map.addLayer(setExtent, {color: 'blue'}, 'Vector Boundary');

// Set input data folder locations
var ancillaryFolder = 'projects/holguin-et-al/assets/AncillaryData/';  // contains output of 2.MakeAncillary_Precip_LST_SM
var imageFolder = 'projects/holguin-et-al/assets/images/';  // contains satellite composites from 1.Landsat_Annual_Composites_WRR
var annualSuffix = '_maskCloudsBARC' + crop + time;


// Set export folders to Asset
var exportFolder = 'projects/holguin-et-al/assets/classifiedBARC/';
var classificationDescription = '_RandomForest_map';
var maxPixel = 500000000;

// Import soil data and convert from ImageCollections to Image.

var polaris_theta_s = ee.ImageCollection('projects/sat-io/open-datasets/polaris/theta_s_mean');
var theta_s_mean_0_5 = polaris_theta_s.reduce(ee.Reducer.median()).clip(setExtent).rename('theta_s');

var polaris_clay_mean= ee.ImageCollection('projects/sat-io/open-datasets/polaris/clay_mean');
var clay_mean_0_5 = polaris_clay_mean.reduce(ee.Reducer.median()).clip(setExtent).rename('clay_%');

var polaris_ksat= ee.ImageCollection('projects/sat-io/open-datasets/polaris/ksat_mean');
var ksat_mean_0_5 = polaris_ksat.reduce(ee.Reducer.median()).clip(setExtent).rename('ksat');


// Classifier creation prep --------------------------------------------
// Name all annual bands
var annual = 18; //(6)
var bandsAnn = [];

var ancillaryDataToUse = ['pr_ann', 'aridity', 'LST_100m_median', 'LST_100m_range']; // pr_ann, aridity, LST_100m_median, LST_100m_range

var bandsAnn = ee.List([
  'NDVI_Annual_mean',
  'EVI_Annual_mean',
  'GI_Annual_mean',
  'NDWI_Annual_mean',
  'Tr_SWIR1_Annual_mean',
  'Tr_SWIR2_Annual_mean',

  'NDVI_Annual_range',
  'EVI_Annual_range',
  'GI_Annual_range',
  'NDWI_Annual_range',
  'Tr_SWIR1_Annual_range',
  'Tr_SWIR2_Annual_range',

  'NDVI_Annual_max',
  'EVI_Annual_max',
  'GI_Annual_max',
  'NDWI_Annual_max',
  'Tr_SWIR1_Annual_max',
  'Tr_SWIR2_Annual_max'
]); 

// All desired variable/band names, Harmonized Sentinel + Ancillary
var annualAndAncillary = bandsAnn.cat(ancillaryDataToUse);

print(annualAndAncillary, "Annual and Ancillary");
 
// load ancillary data created in script 2
var slopeAsset = 'projects/holguin-et-al/assets/DEM_1m_BARC'; // BARC slope
var DEM = ee.Image(slopeAsset).clip(setExtent); 

// Add slope and aspect from BARC DEM
//Map.addLayer(DEM, {min: 0,  max:50,  palette: ['black', 'white']}, 'DEM ')
var terrain = ee.Terrain.products(DEM); 
var slope = terrain.select('slope');
var slopeVis = {min: 0,  max:5,  palette: ['white', 'yellow', 'orange', 'red']};
//Map.addLayer(slope, slopeVis, 'Slope');
var aspect = terrain.select('aspect');
var aspectVis = {  min: 0,  max: 360,  palette: ['blue', 'green', 'yellow', 'orange', 'red', 'purple']};
//Map.addLayer(aspect, aspectVis, 'Aspect');

 
// Add other ancillary variables from code part 2
var aridityAsset2 = ancillaryFolder + year + '_Aridity_GrowSeason_BARC' + crop + time;
var aridity = ee.Image(aridityAsset2);
var aridity2 = aridity.toFloat();

var precipGrowAsset2 = ancillaryFolder + year + '_Precip_GrowSeason_BARC' + crop + time;
var precipGrowing = ee.Image(precipGrowAsset2);
var precipGrowing2 = precipGrowing.toFloat();

var LSTmedianAsset2 = ancillaryFolder + year + '_LST_median_Growing_BARC' +  crop + time;
var LSTmedian = ee.Image(LSTmedianAsset2);
var LSTmedian2 = LSTmedian.toFloat();
 
var LSTrangeAsset2 = ancillaryFolder + year + '_LST_range_Growing_BARC' + crop + time;
var LSTrange = ee.Image(LSTrangeAsset2);
var LSTrange2 = LSTrange.toFloat();

// Create Annual Classifier
  // Load imagery
  var img_1 = ee.Image(imageFolder + year + "_" + annual + '_Ann' + annualSuffix); //(7) _Ann, _Red
print(img_1, 'img_1');
  var img_2 = img_1.select(bandsAnn).clip(setExtent);
print(img_2, 'img_2'); 

print(img_1.bandNames(), 'VI composite bands');

  // add ancillary data
  var annualOnly2 = ee.Image.cat(img_2, precipGrowing2, aridity2, LSTmedian2, LSTrange2,
theta_s_mean_0_5, clay_mean_0_5, ksat_mean_0_5, slope, aspect).clip(setExtent); // precipGrowing2, aridity2, LSTmedian2, LSTrange2,
  // theta_s_mean_0_5, clay_mean_0_5, ksat_mean_0_5, slope, aspect, edge_efect

print(annualOnly2, 'annualOnly2');

var predictors = annualOnly2;
Map.addLayer(predictors, {color: 'blue'}, 'Predictors');

// Combine all features into a single image
var featureImage = annualOnly2;

// Extract sample points from crop yield raster
var SamplePoints = yieldRaster.sample({
    region: setExtent, // changed from region to setExtent
    scale: 5,
    numPixels: 2000, // 2000 has been default
    geometries: true
});

// Split into training (70%) and validation (30%) sets
var SampleData = SamplePoints.randomColumn('random');
var trainingPoints = SampleData.filter(ee.Filter.lt('random', 0.7)); // = 1400 points for 2000; 2100 points for 3000
var validationPoints = SampleData.filter(ee.Filter.gte('random', 0.7));

print(trainingPoints, 'training points');
// Extract training features
var trainingData = featureImage.sampleRegions({
    collection: trainingPoints,
    properties: ['b1'],
    scale: 5
});

// Export training Data, export to asset, call and merge tables, then generate model
Export.table.toDrive({
  collection: trainingData,
  description: 'Training_Data' + crop + '_' + year + time,
  fileFormat: 'CSV',
  folder: 'Holguin et al/Assets/GEE_Outputs/'
});

// Train Random Forest Regression Model
var rfModel = ee.Classifier.smileRandomForest(150) // 100-200
    .setOutputMode('REGRESSION')
    .train({
        features: trainingData, // switch for merged table
        classProperty: 'b1'
    });

// Apply model to predict crop yield across the region, based on what year featureImage is
var predictedYield = featureImage.classify(rfModel).rename('Predicted_Yield');


// Define visualization parameters
var yieldVisCorn = {min: 30, max: 260, palette: ['blue', 'yellow', 'red']};
var yieldVIsSoybeans = {min: 10, max: 75, palette: ['blue', 'yellow', 'red']};

print(predictedYield, 'Predicted Yield');
Map.addLayer(yieldRaster, yieldVisCorn, 'Observed Crop Yield');
Map.addLayer(predictedYield.select('Predicted_Yield'), yieldVisCorn, 'Predicted Crop Yield');
Map.centerObject(predictedYield, 14),

// Export the prediction map as an image
Export.image.toDrive({
    image: predictedYield,
    description: 'Predicted_Yield_Map'  + crop + '_' + year + time,
    scale: 5,
    region: region,
    fileFormat: 'GeoTIFF',
    folder: 'Holguin et al/Assets/GEE_Outputs/'
});

// Create a scatterplot comparing observed to predicted -------------
// Extract a sample of points from the predicted and observed yield layers
var scatterPoints = predictedYield.addBands(yieldRaster).sample({
    region: setExtent,
    scale: 5,  // Match resolution
    numPixels: 1000,  // Limit to 5000 to avoid UI limit
    geometries: true
});


// Ensure all points have valid values
var validPoints = scatterPoints.filter(ee.Filter.notNull(['b1', 'Predicted_Yield']));
print(scatterPoints, 'scatter points'); // tried changing to Validation Points, but did not work


// Create scatterplot
var scatterplot = ui.Chart.feature.byFeature(scatterPoints, 'b1', 'Predicted_Yield')
  .setChartType('ScatterChart')
  .setOptions({
    title: 'Observed vs. Predicted Yield',
    hAxis: {title: 'Observed Yield (b1)'},
    vAxis: {title: 'Predicted Yield'},
    pointSize: 1,  // Smaller points for better visibility
    series: {0: {color: 'blue'}}
  });

print(scatterplot);

Export.table.toDrive({
  collection: validPoints,
  description: 'Pred_vs_Obs' + crop + '_' + year + time,
  fileFormat: 'CSV',
  folder: 'Holguin et al/Assets/GEE_Outputs/'
});

//print('Raw sample size:', samplePoints.size());  // Before filtering
print('Valid sample size:', validPoints.size());  // After filtering


// Variable Importance in %
// Get the variable importance dictionary
var explanation = rfModel.explain();
var variableImportance = ee.Dictionary(explanation.get('importance'));

// Calculate the total sum of importance values
var totalImportance = variableImportance.values().reduce(ee.Reducer.sum());

// Normalize the importance values to percentages
var normalizedImportance = variableImportance.map(function(key, value) {
  return ee.Number(value).divide(totalImportance).multiply(100);
});

// Convert the normalized importance to a feature for charting
var importanceFeature = ee.Feature(null, normalizedImportance);

// Create and display a bar chart
var chart = ui.Chart.feature.byProperty(importanceFeature)
  .setChartType('ColumnChart')
  .setOptions({
    title: 'Random Forest Variable Importance (Percentage)',
    legend: { position: 'none' },
    hAxis: { title: 'Bands' },
    vAxis: { title: 'Importance (%)' }
  });

print(chart);


/*
// Adding a legend to the map ---------------------------------------
var palette = ['blue', 'green', 'yellow','orange', 'red'];

function makeColorBarParams(yieldVis) {
  var N = palette.length;  // Number of colors
  return {
    bbox: [0, 0, 1, N],  // Adjust for height according to the number of colors
    dimensions: '20x' + (N * 20),  // Set each box height to 20px, total height depends on the number of colors
    format: 'png',
    min: 0,
    max: N - 1,  // Ensure max corresponds to the number of colors in the palette
    palette: palette,
  };
}

// Set position of panel
var legendpos = ui.Panel({
  style: {
    position: 'bottom-left',
    padding: '8px 10px'
  }
});
 
// Create legend title
var legendTitle = ui.Label({
  value: 'Yield Legend',
  style: {
    fontWeight: 'bold',
    fontSize: '16px',
    margin: '0 0 4px 0',
    padding: '0'
  }
});

// Add the title to the panel
legendpos.add(legendTitle);

// Add text on top of the legend
legendpos.add(ui.Label('Max'));

// Create a thumbnail for the legend with each box representing a color
var thumbnail = ui.Thumbnail({
  image: ee.Image.pixelLonLat().select('latitude').int(),
  params: makeColorBarParams(palette),
  style: {
    position: 'bottom-center',
    stretch: 'vertical',
    margin: '0px 8px',
    maxHeight: '200px',
  }});

// Add the thumbnail to the legend
legendpos.add(thumbnail);

// Add text on the bottom of the legend
legendpos.add(ui.Label('Min'));

// Add the legend to the map
Map.add(legendpos);

// LEGEND 2

var palette2 = ['white', 'yellow', 'orange', 'red'];
var palette3 = ['blue', 'green', 'yellow', 'orange', 'red', 'purple'];
// Creates a color bar thumbnail image for the legend from the given color palette
function makeColorBarParams2(palette2) {
  var N = palette2.length;
  return {
    bbox: [0, 0, 1, N],  // Adjust for height according to the number of colors
    dimensions: '20x' + (N * 20),
    format: 'png',
    min: 0,
    max: N - 1, 
    palette: palette2,
  };
}

// Set position of panel
var legendpos2 = ui.Panel({
  style: {
    position: 'bottom-right',
    padding: '8px 10px'
  }
});
 
// Create legend title
var legendTitle2 = ui.Label({
  value: ['Slope & Aspect Legend'],
  style: {
    fontWeight: 'bold',
    fontSize: '16px',
    margin: '0 0 4px 0',
    padding: '0'
  }
});

// Add the title to the panel
legendpos2.add(legendTitle2);

// Add text on top of the legend
legendpos2.add(ui.Label('Max'));

// Create a thumbnail for the legend with each box representing a color
var thumbnail2 = ui.Thumbnail({
  image: ee.Image.pixelLonLat().select('latitude').int(),
  params: makeColorBarParams2(palette2),
  style: {position: 'bottom-left', stretch: 'vertical', margin: '0px 8px', maxHeight: '200px'}
});

// Add the thumbnail to the legend
legendpos2.add(thumbnail2);

var thumbnail3 = ui.Thumbnail({
  image: ee.Image.pixelLonLat().select('latitude').int(),
  params: makeColorBarParams2(palette3),
  style: {position: 'bottom-right', stretch: 'vertical', margin: '0px 8px', maxHeight: '200px'}
});

// Add the thumbnail to the legend
legendpos2.add(thumbnail3);

// Add text on the bottom of the legend
legendpos2.add(ui.Label('Min'));

// Add the legend to the map
Map.add(legendpos2);
*/
