/* Landsat Annual Composites
'NDVI','EVI','GI','NDWI','Tr_SWIR1','Tr_SWIR2'
// 14 changes to make; Follow (1) - (14) in order, then run the whole script to generate composites.
*/

// set extent -------------------------------------------------------------
// BARC shapefile
var BARC = ee.FeatureCollection("projects/holguin-et-al/assets/barc_outline_for_cropping");
print(BARC);
// set region name for image metadata
var setExtent = BARC;
var crop = "_Soybean"; //(1) _Corn, _Soybean,// _Wheat
var time = "_Annual"; //(2)_Reduced, _Annual

var region = 'Beltsville Agricultural Research Center';
Map.addLayer(BARC);
var Soybean2018 = ee.FeatureCollection('projects/holguin-et-al/assets/1_footprint_files/footprint_Soybean_2018');
Map.addLayer(Soybean2018);

//set year
// Years Needed:  Corn/Soybeans 2014-2018 | Wheat: 2015-2019
var startYear = 2017; //(3)
var endYear = 2017; //(4)

// Set info for asset 
var assetFolder = 'projects/holguin-et-al/assets/images'; // adjust path for user's desired Assets location

// turn asset export on/off
var exportToAsset = 1;
var exportToDrive = 0;

// options for Drive export
// currently exports as a int16s, with values multiplied by 1000
var outputCRS = 'EPSG:5070';
var gDriveFolder = 'AC_images';

// set bands to composite
// quality mosaic/output bands for indice maximums
var outBands = ee.List(['NDVI','EVI','GI','NDWI','Tr_SWIR1','Tr_SWIR2']);

// Export folders: to Asset
// adjust path for user's desired Assets location
var exportFolder = 'users/ee-anneliseholguin/USDA/';
var classificationDescription = '_randomForest_train';
var maxPixel = 25269319576; // 500000000;

// end user specifications
// get year list and map over it
var years = [];
for (var i = startYear; i <= endYear; i++) {
    years.push(i);
}

// image bands to retrieve: Landsat 8
var bandNamesL8 = ee.List(['SR_B2','SR_B3','SR_B4','SR_B5','SR_B6','SR_B7', 'QA_PIXEL']);
//B2: Blue
//B3: Green
//B4: Red
//B5: NIR
//B6: SWIR 1
//B7: SWIR 2


var compositeStart = ee.Date(startYear + '-04-01');  //(5) Corn -04-01, Soybeans -04-01, Wheat -09-15
var compositeEnd = ee.Date(endYear + '-11-15');  //(6) Corn -10-31 OR -07-31, Soybeans -11-15 OR -08-15, Wheat -07-01
print(compositeStart, "Composite Start");
print(compositeEnd, "Composite End");

//years.map(function(year){
years.map(function(year){


  // make lists of variable series for annual imagery
 
  // Annual VI Variables
  var isAnnual = 1;
var compositeStart = ee.Date(ee.Number(startYear).format().cat('-04-01')); //(7) Corn -04-01, Soybeans -04-01, Wheat -09-15
var compositeEnd = ee.Date(ee.Number(endYear).format().cat('-11-15')); //(8) Corn -10-31 OR -07-31, Soybeans -11-15 OR -08-15, Wheat -07-01

  var assetID = ee.String(assetFolder).cat(ee.Number(year).format()).cat('_18_Red_maskCloudsBARC').cat(crop).cat(time); //(9) # AND Ann or Red
  var descript = ee.Number(year).format().cat('_AnnualIndices').cat(crop).cat(time); //(10) _AnnualIndices, _ReducedIndices
  var gDriveDescript = ee.Number(year).format().cat('_Ind_001_int3e');
 


  // band month labels
  var bandNum = ee.String('14'); // (11)
  var startMillis = compositeStart.millis();
  print(startMillis, "Start Millis");
 
  // load and process satellite data --------------------------------------------------------
 
  // get imagery
 
  // Landsat 8
  var l8 = ee.ImageCollection("LANDSAT/LC08/C02/T1_L2")
      .select(bandNamesL8) 
      .filterDate(compositeStart, compositeEnd)
      .filterBounds(setExtent);
  
var beginDate = startYear + '-04-01';   //(12) Corn -04-01, Soybeans -04-01, Wheat -09-15
var endDate = endYear + '-11-15';  //(13) Corn -10-31 OR -07-31, Soybeans -11-15 OR -08-15, Wheat -07-01 OR -04-01
var scale = 10;

var FoIbuffer = BARC;
// var FoIbuffer = FoI.buffer(-1*scale/2); // buffer inward Sentinel-2 possible mixed pixels.
// var FoIbuffer = FoI.buffer(-1*scale) // buffer inward Sentinel-2 possible mixed pixels.

var criteria = ee.Filter.and(ee.Filter.bounds(FoIbuffer), ee.Filter.date(beginDate,endDate));

// Function to mask clouds and cloud shadows using the QA_PIXEL band
function maskL8sr(image) {
  var qa = image.select('QA_PIXEL');
  
  // Bits 3 (cloud shadow), 4 (snow), and 5 (cloud) should be 0 (clear)
  var cloudShadowBitMask = 1 << 3;
  var snowBitMask = 1 << 4;
  var cloudBitMask = 1 << 5;

  // Create a mask that selects only clear conditions
  var mask = qa.bitwiseAnd(cloudShadowBitMask).eq(0)
                .and(qa.bitwiseAnd(snowBitMask).eq(0))
                .and(qa.bitwiseAnd(cloudBitMask).eq(0));

  return image.updateMask(mask);
}

// Scale Landsat 8 Collection 2 Level-2 SR bands to real reflectance (0–1)
function scaleL8sr(img) {
  // Apply USGS scale factor to SR_B2–SR_B7
  var scaled = img.select(['SR_B2','SR_B3','SR_B4','SR_B5','SR_B6','SR_B7'])
                  .multiply(0.0000275)
                  .subtract(0.2);
  // Keep QA_PIXEL or any other needed bands unscaled
  return img.addBands(scaled, null, true);
}


// Apply the cloud mask to your Landsat 8 collection
var l8_cloud = l8
    .filter(criteria)
    .map(scaleL8sr)
    .map(maskL8sr);


 
  // function to add greenness indices and time, and clip to polygon boundary
  var addGreenTimeBands = function(image) {
    return image.clip(setExtent)
    // NDVI (NIR and Red)
    .addBands(image.normalizedDifference(['SR_B5','SR_B4']).rename('NDVI'))
    // Greeness index (NIR/green)
    .addBands(image.select('SR_B5').divide(image.select('SR_B3')).rename('GI_raw'))
    // EVI
    .addBands(image.expression(
      '2.5 * ((NIR * s - RED * s) / (NIR * s + 6 * RED * s - 7.5 * BLUE * s + 1))', {
        'NIR': image.select('SR_B5'),
        'RED': image.select('SR_B4'),
        'BLUE': image.select('SR_B2'),
        's'  : 0.0001 // band scale factor for SR product
      }).rename('EVI'))
    // Tr_SWIR1
    .addBands(image.expression(
      '(1 - SWIR1) * (1 - SWIR1) / (2*SWIR1)', {
        'SWIR1': image.select('SR_B6'),
      }).rename('Tr_SWIR1_raw'))
    // Tr_SWIR2
    .addBands(image.expression(
      '(1 - SWIR2) * (1 - SWIR2) / (2*SWIR2)', {
        'SWIR2': image.select('SR_B7'),
      }).rename('Tr_SWIR2_raw'))  
    // Normalized Difference Water Index (nir and swir b5, Gao 1996)
    .addBands(image.normalizedDifference(['SR_B5','SR_B6']).rename('NDWI'))
    // system time
    .addBands(image.metadata('system:time_start').rename("time"));
  };
 
  // apply functions over the image collection
  var l8_cloud_VI_raw = l8_cloud
//    .map(buffBaddies)
    .map(addGreenTimeBands);
  print(l8_cloud_VI_raw, "l8_cloud_VI_raw, raw SWIRs");   
  
 // Compute mean and standard deviation for each raw band
var stats_SWIR1 = l8_cloud_VI_raw.select('Tr_SWIR1_raw').reduce(ee.Reducer.mean().combine({
  reducer2: ee.Reducer.stdDev(),
  sharedInputs: true
}));
var stats_SWIR2 = l8_cloud_VI_raw.select('Tr_SWIR2_raw').reduce(ee.Reducer.mean().combine({
  reducer2: ee.Reducer.stdDev(),
  sharedInputs: true
}));
var stats_GI = l8_cloud_VI_raw.select('GI_raw').reduce(ee.Reducer.mean().combine({
  reducer2: ee.Reducer.stdDev(),
  sharedInputs: true
}));

  // Extract stats
  var mean_SWIR1 = stats_SWIR1.select('Tr_SWIR1_raw_mean');
  var std_SWIR1 = stats_SWIR1.select('Tr_SWIR1_raw_stdDev');

  var mean_SWIR2 = stats_SWIR2.select('Tr_SWIR2_raw_mean');
  var std_SWIR2 = stats_SWIR2.select('Tr_SWIR2_raw_stdDev');

  var mean_GI = stats_GI.select('GI_raw_mean');
  var std_GI = stats_GI.select('GI_raw_stdDev');

  // Function to z-score normalize raw bands
  var zScoreNormalize = function(image) {
    var z_SWIR1 = image.select('Tr_SWIR1_raw')
      .subtract(mean_SWIR1)
      .divide(std_SWIR1)
      .rename('Tr_SWIR1');

   var z_SWIR2 = image.select('Tr_SWIR2_raw')
     .subtract(mean_SWIR2)
      .divide(std_SWIR2)
      .rename('Tr_SWIR2');

    var z_GI = image.select('GI_raw')
      .subtract(mean_GI)
      .divide(std_GI)
      .rename('GI');

  return image.addBands(z_SWIR1).addBands(z_SWIR2).addBands(z_GI);
};

var l8_cloud_VI = l8_cloud_VI_raw.map(zScoreNormalize);

  
  // select bands of interest (needs to include the time band)
  var t1 = l8_cloud_VI.select(outBands);

  // get maximum value composites
  var bandMeans = t1.mean();
  // rename bands
  var outImageAnn = bandMeans.rename([
    ee.Algorithms.String(bandMeans.bandNames().get(0)).cat('_Annual_mean'),
    ee.Algorithms.String(bandMeans.bandNames().get(1)).cat('_Annual_mean'),
    ee.Algorithms.String(bandMeans.bandNames().get(2)).cat('_Annual_mean'),
    ee.Algorithms.String(bandMeans.bandNames().get(3)).cat('_Annual_mean'),
    ee.Algorithms.String(bandMeans.bandNames().get(4)).cat('_Annual_mean'),
    ee.Algorithms.String(bandMeans.bandNames().get(5)).cat('_Annual_mean'),
  ]);

  // add range (max - min) ----------------
  var bandMaxes = t1.max();
  // rename bands
  var bandMaxesAnn = bandMaxes.rename([
    ee.Algorithms.String(bandMeans.bandNames().get(0)).cat('_Annual_max'),
    ee.Algorithms.String(bandMeans.bandNames().get(1)).cat('_Annual_max'),
    ee.Algorithms.String(bandMeans.bandNames().get(2)).cat('_Annual_max'),
    ee.Algorithms.String(bandMeans.bandNames().get(3)).cat('_Annual_max'),
    ee.Algorithms.String(bandMeans.bandNames().get(4)).cat('_Annual_max'),
    ee.Algorithms.String(bandMeans.bandNames().get(5)).cat('_Annual_max'),    
    ])
  // get minimum values
  var bandMins = t1.min();
  // get ranges
  var bandRanges = bandMaxes.subtract(bandMins);
  // rename bands
  var bandRangesAnn = bandRanges.rename([
    ee.Algorithms.String(bandRanges.bandNames().get(0)).cat('_Annual_range'),
    ee.Algorithms.String(bandRanges.bandNames().get(1)).cat('_Annual_range'),
    ee.Algorithms.String(bandRanges.bandNames().get(2)).cat('_Annual_range'),
    ee.Algorithms.String(bandRanges.bandNames().get(3)).cat('_Annual_range'),
    ee.Algorithms.String(bandRanges.bandNames().get(4)).cat('_Annual_range'),
    ee.Algorithms.String(bandRanges.bandNames().get(5)).cat('_Annual_range'),
  ]);

  // add to outImage
  var outImage = ee.Image.cat(outImageAnn, bandMaxesAnn, bandRangesAnn);
//Map.addLayer(bandRangesSpr)  
  // convert image from double to float to reduce size
  var outImageFloat = outImage.toFloat();

  // add some metadata for asset --------------------
 
  var compositeStart = compositeEnd;  // this will enter the correct year in image metadata
 
  var outImageFinal = outImageFloat.set({
    'system:time_start': startMillis,
    'year'     : compositeStart.get('year') , // (14) if wheat + 1
    'month'    : bandNum,
    'region'   : region
  });
print(outImageFinal);


// reduce file size for Drive exports
  var outImageFinalSmall = outImageFinal.multiply(1000).round().toInt16();


// Visualization ------------------------------------------------------------------
Map.centerObject(setExtent, 13);

 var palette = [
   'FFFFFF', 'CE7E45', 'DF923D', 'F1B555', 'FCD163', '99B718',
   '74A901', '66A000', '529400', '3E8601', '207401', '056201',
   '004C00', '023B01', '012E01', '011D01', '011301'];

  var palette2 = [
    'fff7fb', 'ece2f0', 'd0d1e6', 'a6bddb', '67a9cf', '3690c0',
    '02818a', '016c59', '014636'];
 //var ndviVis = {bands: ['NDVI_Annual_median_23'], min: -0.28, max: 1, palette: palette};
 var Checkdata = outImageFinal.select('GI_Annual_mean').clip(setExtent);
 var Checkdata1 = outImageFinal.select('NDVI_Annual_mean').clip(setExtent);
 var Checkdata2 = outImageFinal.select('EVI_Annual_mean').clip(setExtent);
 var Checkdata3 = outImageFinal.select('NDWI_Annual_mean').clip(setExtent);
 var Checkdata4 = outImageFinal.select('Tr_SWIR1_Annual_mean').clip(setExtent);
 var Checkdata5 = outImageFinal.select('Tr_SWIR2_Annual_mean').clip(setExtent);
 var Checkdata6 = outImageFinal.select('GI_Annual_max').clip(setExtent);
 var Checkdata7 = outImageFinal.select('NDVI_Annual_max').clip(setExtent);
 var Checkdata8 = outImageFinal.select('EVI_Annual_max').clip(setExtent);
 var Checkdata9 = outImageFinal.select('NDWI_Annual_max').clip(setExtent);
 var Checkdata10 = outImageFinal.select('Tr_SWIR1_Annual_max').clip(setExtent);
 var Checkdata11 = outImageFinal.select('Tr_SWIR2_Annual_max').clip(setExtent);
 var Checkdata12 = outImageFinal.select('GI_Annual_range').clip(setExtent);
 var Checkdata13 = outImageFinal.select('NDVI_Annual_range').clip(setExtent);
 var Checkdata14 = outImageFinal.select('EVI_Annual_range').clip(setExtent);
 var Checkdata15 = outImageFinal.select('NDWI_Annual_range').clip(setExtent);
 var Checkdata16 = outImageFinal.select('Tr_SWIR1_Annual_range').clip(setExtent);
 var Checkdata17 = outImageFinal.select('Tr_SWIR2_Annual_range').clip(setExtent);
//var Checkdata6 = FinalLayers.select('b1').clip(setExtent)
//var Checkdata7 = FinalLayers.select('b1_1').clip(setExtent)
//var Checkdata8 = FinalLayers.select('b1_2').clip(setExtent)
// greenest images
//Map.addLayer(Checkdata, ndviVis, 't1 ndvi', true);
// Map.addLayer(Checkdata, {min:2, max: 8, palette: palette}, 'GI mean - annual');
// Map.addLayer(Checkdata1, {min:0, max: 1, palette: palette}, 'NDVI mean - annual');
// Map.addLayer(Checkdata2, {min:0, max: 0.7, palette: palette}, 'EVI mean - annual');
//Map.addLayer(Checkdata3, {min:-0.2, max: 0.4, palette: palette}, 'NDWI mean - annual');
Map.addLayer(Checkdata4, {min: -3, max: 3, palette: palette}, 'Tr_SWIR1 mean - annual');
Map.addLayer(Checkdata5, {min:-3, max: 3, palette: palette}, 'Tr_SWIR2 mean - annual');
// Map.addLayer(Checkdata6, {min:1, max: 16, palette: palette}, 'GI max - annual');
Map.addLayer(Checkdata7, {min:0.4, max: 1, palette: palette}, 'NDVI max - annual');
// Map.addLayer(Checkdata8, {min:0.3, max: 1.2, palette: palette}, 'EVI max - annual');
// Map.addLayer(Checkdata9, {min: 0, max: 0.6, palette: palette}, 'NDWI max - annual');
Map.addLayer(Checkdata10, {min:-3, max: 3, palette: palette}, 'Tr_SWIR1 max - annual');
Map.addLayer(Checkdata11, {min:-3, max: 3, palette: palette}, 'Tr_SWIR2 max - annual');
// Map.addLayer(Checkdata12, {min:1, max: 13, palette: palette}, 'GI range - annual');
// Map.addLayer(Checkdata13, {min:0, max: 1, palette: palette}, 'NDVI range - annual');
// Map.addLayer(Checkdata14, {min:0, max: 1.5, palette: palette}, 'EVI range - annual');
// Map.addLayer(Checkdata15, {min:0, max: 1, palette: palette}, 'NDWI range - annual');
Map.addLayer(Checkdata16, {min:-3, max: 3, palette: palette2}, 'Tr_SWIR1 range - annual');
Map.addLayer(Checkdata17, {min:-3, max: 3, palette: palette2}, 'Tr_SWIR2 range - annual');
// Map.addLayer(Checkdata2, {min:-3, max: 3, palette: LSTpalette}, 'LST - annual');
//Map.addLayer(Checkdata3, {min:0, max: 1, palette: LSTpalette}, 'Aridity - annual');
//Map.addLayer(Checkdata4, {min:0, max: 100, palette: NPPpalette}, 'b1');
//Map.addLayer(Checkdata5, {min:0, max: 1, palette: LSTpalette}, 'b1_1');
//Map.addLayer(Checkdata6, {min:0, max: 1, palette: LSTpalette}, 'b1_2');
 
var test = (Checkdata7).clip(Soybean2018);
Map.addLayer(test, {min:0.4, max: 1, palette: palette}, 'NDVI max - annual CROPPED');

  // Export to asset ---------------------------------------------------------------
  // pretty sure I'm using the default pyramiding policy
  if(exportToAsset > 0) {
    Export.image.toAsset({
      image: outImageFinal,
      description: descript.getInfo(),
      assetId: assetID.getInfo(),
      scale: 10, // updated from 30 to 10
      region: setExtent.geometry().bounds(),
      pyramidingPolicy: {'.default':'mean'},
      maxPixels: maxPixel
    });
  }  
 
  // and to drive
  if(exportToDrive > 0) {
    Export.image.toDrive({
      image: outImageFinalSmall,
      description: gDriveDescript.getInfo(),
      scale: 10, // updated from 30 to 10
      region: setExtent.geometry().bounds(), 
      crs: outputCRS,
      folder: gDriveFolder,
      maxPixels: maxPixel
    });
  }  
 
});

// LEGEND for Palette with 17 Color Boxes

// Creates a color bar thumbnail image for the legend from the given color palette
function makeColorBarParams2(palette) {
  var N = palette.length;  // Number of colors (17 in your case)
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
var legendTitle2 = ui.Label({
  value: 'Legend',
  style: {
    fontWeight: 'bold',
    fontSize: '16px',
    margin: '0 0 4px 0',
    padding: '0'
  }
});

// Add the title to the panel
legendpos.add(legendTitle2);

// Add text on top of the legend
legendpos.add(ui.Label('Max'));

// Define the color palette (17 colors in total)
var palette = [
  'FFFFFF', 'CE7E45', 'DF923D', 'F1B555', 'FCD163', '99B718',
  '74A901', '66A000', '529400', '3E8601', '207401', '056201',
  '004C00', '023B01', '012E01', '011D01', '011301'
];

// Create a thumbnail for the legend with each box representing a color
var thumbnail = ui.Thumbnail({
  image: ee.Image.pixelLonLat().select('latitude').int(),
  params: makeColorBarParams2(palette),
  style: {position: 'bottom-center', stretch: 'vertical', margin: '0px 8px', maxHeight: '200px'}
});

// Add the thumbnail to the legend
legendpos.add(thumbnail);

// Add text on the bottom of the legend
legendpos.add(ui.Label('Min'));

// Add the legend to the map
Map.add(legendpos);


// LEGEND for Palette2

// Creates a color bar thumbnail image for use in legend from the given color palette
function makeColorBarParams3(palette) {
  return {
    bbox: [17, 0, 0, 8],
    dimensions: '10x196',
    format: 'png',
    min: 0,
    max: 9,
    palette: palette2,
  };
}
// set position of panel
var legendpos3 = ui.Panel({
  style: {
    position: 'bottom-right',
    padding: '8px 10px'
  }
});
 
 
// Create legend title
var legendTitle3 = ui.Label({
  value: 'Legend2',
  style: {
    fontWeight: 'bold',
    fontSize: '16px',
    margin: '0 0 4px 0',
    padding: '0'
    }
});

// Add the title to the panel
legendpos3.add(legendTitle3); 

// create text on top of legend
var panel = ui.Panel({
    widgets: [
      ui.Label('Max')
    ],
  });

legendpos3.add(panel);
  
var palette2 = [
  'fff7fb', 'ece2f0', 'd0d1e6', 'a6bddb', '67a9cf', '3690c0',
  '02818a', '016c59', '014636'];

// create thumbnail from the image
var thumbnail = ui.Thumbnail({
  image: ee.Image.pixelLonLat().select('latitude').int(),
  params: makeColorBarParams2(palette2),
  style: {position: 'bottom-center', stretch: 'vertical', margin: '0px 8px', maxHeight: '200px'}

});

// add the thumbnail to the legend
legendpos3.add(thumbnail);

// create text on bottom of legend
var panel3 = ui.Panel({
    widgets: [
      ui.Label('Min')
    ],
  });

legendpos3.add(panel3);

Map.add(legendpos3);
