/* Harmonized Sentinel-2 Annual Composites
14 changes to make
*/

// set extent -------------------------------------------------------------
// BARC shapefile
var BARC = ee.FeatureCollection("projects/holguin-et-al/assets/barc_outline_for_cropping");
print(BARC);
var bandNum = '19'; //
// set region name for image metadata
var setExtent = BARC;
var crop = "_Wheat"; //(1) _Corn, _Soybean,// _Wheat
var time = "_Annual"; //(2)_Reduced, _Annual

var region = 'Beltsville Agricultural Research Center';
Map.addLayer(BARC);

// set year ------------------------------------------------
// Years Needed: 
// Corn/Soybeans 2019-2024 | Wheat: 2020-2024
var startYear = 2019; //(3) 
var endYear = 2020; //(4)

// Set info for asset -------------------------------------------------------------
var assetFolder = 'projects/holguin-et-al/assets/images/';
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
var years = [endYear];
// for (var i = startYear; i <= endYear; i++) {
//     years.push(i);
// }

// image bands to retrieve: Harmonized Sentinel 2
var bandNamesHS2 = ee.List(['B2','B3','B4','B5','B6','B8A','B11','B12']);
//B2: Blue (496.6nm (S2A) / 492.1nm (S2B))
//B3: Green (560nm (S2A) / 559nm (S2B))
//B4: Red (664.5nm (S2A) / 665nm (S2B))
//B5: Red Edge 1 (703.9nm (S2A) / 703.8nm (S2B))
//B6: Red Edge 2 (740.2nm (S2A) / 739.1nm (S2B))
//B8: Near Infrared (835.1nm (S2A) / 833nm (S2B))
//B11: Short-wave Infrared 1 (1613.7nm (S2A) / 1610.4nm (S2B))
//B12: Short-wave infrared 2 (2202.4nm (S2A) / 2185.7nm (S2B))
//QA60: Cloud mask (Masked out between 2022-01-25 to 2024-02-28 inclusive.) 

var compositeStart = ee.Date(startYear + '-09-15');  //(5) Corn -04-01, Soybeans -04-01, Wheat -09-15
var compositeEnd = ee.Date(endYear + '-07-01');  //(6) Corn -10-31 OR -07-31, Soybeans -11-15 OR -08-15, Wheat -07-01
print(compositeStart, "Composite Start");
print(compositeEnd, "Composite End");

//years.map(function(year){
years.map(function(year){


  // make lists of variable series for annual imagery
 
  // Annual VI Variables
  var isAnnual = 1;
var compositeStart = ee.Date(ee.Number(startYear).format().cat('-09-15')); //(7) Corn -04-01, Soybeans -04-01, Wheat -09-15
var compositeEnd = ee.Date(ee.Number(endYear).format().cat('-07-01')); //(8) Corn -10-31 OR -07-31, Soybeans -11-15 OR -08-15, Wheat -07-01


  // band month labels
  var bandNum = bandNum;
  var startMillis = compositeStart.millis();
  print(startMillis, "Start Millis");
  
  var assetID = ee.String(assetFolder).cat(ee.Number(year).format()).cat('_' + bandNum + '_Ann_maskCloudsBARC').cat(crop).cat(time); //(9) # AND Ann or Red
  var descript = ee.Number(year).format().cat(time + 'Indices').cat(crop).cat(time); //(10) _AnnualIndices, _ReducedIndices
  var gDriveDescript = ee.Number(year).format().cat('_Ind_001_int3e');
 
 
  // load and process satellite data --------------------------------------------------------
 
  // get imagery
 
  // Harmonized Sentinel 2
  var hs2 = ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
      .select(bandNamesHS2) 
      .filterDate(compositeStart, compositeEnd)
      .filterBounds(setExtent);
  
var beginDate = startYear + '-09-15';   //(12) Corn -04-01, Soybeans -04-01, Wheat -09-15
var endDate = endYear + '-07-01';  //(13) Corn -10-31 OR -07-31, Soybeans -11-15 OR -08-15, Wheat -07-01 OR -04-01
var scale = 10;

var FoIbuffer = BARC;
// var FoIbuffer = FoI.buffer(-1*scale/2); // buffer inward Sentinel-2 possible mixed pixels.
// var FoIbuffer = FoI.buffer(-1*scale) // buffer inward Sentinel-2 possible mixed pixels.

var criteria = ee.Filter.and(ee.Filter.bounds(FoIbuffer), ee.Filter.date(beginDate,endDate));

var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED').filter(criteria);

var QA_BAND = 'cs_cdf';
var CLEAR_THRESHOLD = 0.75;
var hs2_cloud = hs2
    .linkCollection(csPlus, [QA_BAND])
    .map(function(img) {
      return img.updateMask(img.select(QA_BAND).gte(CLEAR_THRESHOLD));
    });
 

  // create a function to buffer Landsat edges and remove bad pixels with 3 km buffer
  var buffBaddies = function(image){
    return image.clip(image.geometry().buffer(-3000));
  };
 
  // function to add greenness indices and time, and clip to polygon boundary
  var addGreenTimeBands = function(image) {
    return image.clip(setExtent)
    // NDVI
    .addBands(image.normalizedDifference(['B8A','B4']).rename('NDVI'))
    // Greeness index (NIR/green)
    .addBands(image.select('B8A').divide(image.select('B3')).rename('GI_raw'))
    // EVI
    .addBands(image.expression(
      '2.5 * ((NIR * s - RED * s) / (NIR * s + 6 * RED * s - 7.5 * BLUE * s + 1))', {
        'NIR': image.select('B8A'),
        'RED': image.select('B4'),
        'BLUE': image.select('B2'),
        's'  : 0.0001 // band scale factor for SR product
      }).rename('EVI'))
    // Tr_SWIR1
    .addBands(image.expression(
      '(1 - SWIR1) * (1 - SWIR1) / (2*SWIR1)', {
        'SWIR1': image.select('B11'),
      }).rename('Tr_SWIR1_raw'))
    // Tr_SWIR2
    .addBands(image.expression(
      '(1 - SWIR2) * (1 - SWIR2) / (2*SWIR2)', {
        'SWIR2': image.select('B12'),
      }).rename('Tr_SWIR2_raw'))  
    // Normalized Difference Water Index (nir and swir b5, Gao 1996)
    .addBands(image.normalizedDifference(['B8A','B11']).rename('NDWI'))
    // system time
    .addBands(image.metadata('system:time_start').rename("time"));
  };
 
  // apply functions over the image collection
  var hs2_cloud_VI_raw = hs2_cloud
    .map(buffBaddies)
    .map(addGreenTimeBands);
  print(hs2_cloud_VI_raw, "hs2_cloud_VI, raw SWIRs");   
  
 // Compute mean and standard deviation for each raw band
var stats_SWIR1 = hs2_cloud_VI_raw.select('Tr_SWIR1_raw').reduce(ee.Reducer.mean().combine({
  reducer2: ee.Reducer.stdDev(),
  sharedInputs: true
}));
var stats_SWIR2 = hs2_cloud_VI_raw.select('Tr_SWIR2_raw').reduce(ee.Reducer.mean().combine({
  reducer2: ee.Reducer.stdDev(),
  sharedInputs: true
}));
var stats_GI = hs2_cloud_VI_raw.select('GI_raw').reduce(ee.Reducer.mean().combine({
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

var hs2_cloud_VI = hs2_cloud_VI_raw.map(zScoreNormalize);

  
  // select bands of interest (needs to include the time band)
  var t1 = hs2_cloud_VI.select(outBands);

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
// var Checkdata = outImageFinal.select('GI_Annual_mean_18').clip(setExtent);
// var Checkdata1 = outImageFinal.select('NDVI_Annual_mean_18').clip(setExtent);
// var Checkdata2 = outImageFinal.select('EVI_Annual_mean_18').clip(setExtent);
// var Checkdata3 = outImageFinal.select('NDWI_Annual_mean_18').clip(setExtent);
// var Checkdata4 = outImageFinal.select('Tr_SWIR1_Annual_mean_18').clip(setExtent);
// var Checkdata5 = outImageFinal.select('Tr_SWIR2_Annual_mean_18').clip(setExtent);
// var Checkdata6 = outImageFinal.select('GI_Annual_max_18').clip(setExtent);
// var Checkdata7 = outImageFinal.select('NDVI_Annual_max_22').clip(setExtent);
// var Checkdata8 = outImageFinal.select('EVI_Annual_max_22').clip(setExtent);
// var Checkdata9 = outImageFinal.select('NDWI_Annual_max_22').clip(setExtent);
// var Checkdata10 = outImageFinal.select('Tr_SWIR1_Annual_max_24').clip(setExtent);
// var Checkdata11 = outImageFinal.select('Tr_SWIR2_Annual_max_24').clip(setExtent);
// var Checkdata12 = outImageFinal.select('GI_Annual_range_22').clip(setExtent);
// var Checkdata13 = outImageFinal.select('NDVI_Annual_range_23').clip(setExtent);
// var Checkdata14 = outImageFinal.select('EVI_Annual_range_23').clip(setExtent);
// var Checkdata15 = outImageFinal.select('NDWI_Annual_range_23').clip(setExtent);
// var Checkdata16 = outImageFinal.select('Tr_SWIR1_Annual_range_24').clip(setExtent);
// var Checkdata17 = outImageFinal.select('Tr_SWIR2_Annual_range_24').clip(setExtent);
// //var Checkdata6 = FinalLayers.select('b1').clip(setExtent)
//var Checkdata7 = FinalLayers.select('b1_1').clip(setExtent)
//var Checkdata8 = FinalLayers.select('b1_2').clip(setExtent)
// greenest images
//Map.addLayer(Checkdata, ndviVis, 't1 ndvi', true);
// Map.addLayer(Checkdata, {min:2, max: 8, palette: palette}, 'GI mean - annual');
// Map.addLayer(Checkdata1, {min:0, max: 1, palette: palette}, 'NDVI mean - annual');
// Map.addLayer(Checkdata2, {min:0, max: 0.7, palette: palette}, 'EVI mean - annual');
//Map.addLayer(Checkdata3, {min:-0.2, max: 0.4, palette: palette}, 'NDWI mean - annual');
// Map.addLayer(Checkdata4, {min: -3, max: 3, palette: palette}, 'Tr_SWIR1 mean - annual');
// Map.addLayer(Checkdata5, {min:-3, max: 3, palette: palette}, 'Tr_SWIR2 mean - annual');
// Map.addLayer(Checkdata6, {min:1, max: 16, palette: palette}, 'GI max - annual');
// Map.addLayer(Checkdata7, {min:0.4, max: 1, palette: palette}, 'NDVI max - annual');
// Map.addLayer(Checkdata8, {min:0.3, max: 1.2, palette: palette}, 'EVI max - annual');
// Map.addLayer(Checkdata9, {min: 0, max: 0.6, palette: palette}, 'NDWI max - annual');
// Map.addLayer(Checkdata10, {min:-3, max: 3, palette: palette}, 'Tr_SWIR1 max - annual');
// Map.addLayer(Checkdata11, {min:-3, max: 3, palette: palette}, 'Tr_SWIR2 max - annual');
// Map.addLayer(Checkdata12, {min:1, max: 13, palette: palette}, 'GI range - annual');
// Map.addLayer(Checkdata13, {min:0, max: 1, palette: palette}, 'NDVI range - annual');
// Map.addLayer(Checkdata14, {min:0, max: 1.5, palette: palette}, 'EVI range - annual');
// Map.addLayer(Checkdata15, {min:0, max: 1, palette: palette}, 'NDWI range - annual');
// Map.addLayer(Checkdata16, {min:-3, max: 3, palette: palette2}, 'Tr_SWIR1 range - annual');
// Map.addLayer(Checkdata17, {min:-3, max: 3, palette: palette2}, 'Tr_SWIR2 range - annual');
// Map.addLayer(Checkdata2, {min:-3, max: 3, palette: LSTpalette}, 'LST - annual');
//Map.addLayer(Checkdata3, {min:0, max: 1, palette: LSTpalette}, 'Aridity - annual');
//Map.addLayer(Checkdata4, {min:0, max: 100, palette: NPPpalette}, 'b1');
//Map.addLayer(Checkdata5, {min:0, max: 1, palette: LSTpalette}, 'b1_1');
//Map.addLayer(Checkdata6, {min:0, max: 1, palette: LSTpalette}, 'b1_2');
 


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
  //style: {padding: '1px', position: 'bottom-center'}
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
 
