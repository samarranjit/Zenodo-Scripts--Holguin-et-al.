/*
10 changes to make, if wheat, change endYear on each
*/

// set extent -------------------------------------------------------------
// BARC shapefile
var BARC = ee.FeatureCollection("projects/ee-anneliseholguin/assets/1_footprint_files/footprint_Corn_2016"); //(1)
print(BARC);
// set region name for image metadata
var setExtent = BARC;

var region = 'Beltsville Agricultural Research Center';
Map.addLayer(BARC);

var crop = '_Corn'; //(2) _Corn, _Soybean, _Wheat
var time = '_Annual'; //(3) _Annual, _Reduced

// set years
var startYear = 2016; //(3)
var endYear = 2016; //(4)
print(crop, time, startYear, endYear);

// scale to use to write out GRIDMET based rasters (all others =30 m)
var gridmetScaleAsset = 4000; // 4000 is native resolution
var gridmetScaleDrive = 4000; // 4000 is native resolution


// set output folders, crs for Drive export, etc

// adjust path for user's desired Assets location
var assetFolder = 'projects/ee-anneliseholguin/assets/ancillaryData/';
var imageFolder = 'users/ee-anneliseholguin/images';

var outputCRS = 'EPSG:5070';
var gDriveFolder = 'GEE_covariableExports';

// turn export variables off/on

// combo variables : maxGreen-aridity and aridGI have to be run AFTER aridity has been processed
var aridGItoAsset = 0;
var aridGItoDrive = 0;

var maxGreenAridityToAsset = 0;
var maxGreenAridityToDrive = 0;

// slope (obviously only needs to be done once; year independent
var slopeToAsset = 1;
var slopeToDrive = 0;
var slopeKernalRadius = 150;

var PrecipAnnualToAsset = 1;
var PrecipAnnualToDrive = 0;

var PrecipGrowToAsset = 1;
var PrecipGrowToDrive = 0;

var aridityToAsset = 1;
var aridityToDrive = 0;

var Landsat_LSTToAsset = 1;
var Landsat_LSTToDrive = 0;
// End user specifications -------------------------------------------------

// make a vector for years desired
var years = [];
for (var i = startYear; i <= endYear; i++) {
    years.push(i);
}

// map the following over years specified:

years.map(function(year) {

// "Annual" Precip: Growing Season 04/01 - 10/31 ---------------------
if (PrecipAnnualToAsset == 1 || PrecipAnnualToDrive == 1) {
  
  // Set time bounds
  var annualStart = ee.Date(ee.Number(startYear).format().cat('-04-01'));  //(5) Corn and Soybeans: 04-01
  var annualEnd = ee.Date(ee.Number(endYear).format().cat('-10-31')); //(6) Corn -10-31 or -07-31; Soybeans -11-15 or -08-15
  print(annualStart, "annual precip start");
  print(annualEnd, "annual precip end");

  // Load daily precipitation data (mm)
  var precipDaily = ee.ImageCollection('IDAHO_EPSCOR/GRIDMET')
    .select('pr')
    .filterDate(annualStart, annualEnd);

  // Convert setExtent (FeatureCollection) to a Geometry
  var region = setExtent.geometry().bounds();

  // Sum daily precip, reproject, and clip
  var precipAnnual = precipDaily.sum()
    .rename('pr_ann')
    .clip(region);

  print(precipAnnual, 'precip annual');

  // Build export description and ID
  var descript = ee.Number(endYear).format().cat('_Precip_GrowSeason_BARC').cat(crop).cat(time);
  var assetID = ee.String(assetFolder).cat(ee.Number(endYear).format()).cat('_Precip_GrowSeason_BARC').cat(crop).cat(time);

  // Export to Asset
  if (PrecipAnnualToAsset > 0) {
    Export.image.toAsset({
      image: precipAnnual,
      description: descript.getInfo(),
      assetId: assetID.getInfo(),
      scale: 4000,
      region: region,
      pyramidingPolicy: {'.default': 'mean'},
      maxPixels: 1e9
    });
  }

  // Export to Drive
  if (PrecipAnnualToDrive > 0) {
    Export.image.toDrive({
      image: precipAnnual,
      description: descript.getInfo(),
      scale: gridmetScaleDrive,
      region: region,
      crs: outputCRS,
      folder: gDriveFolder,
      maxPixels: 1e9
    });
  }

  // Visualize on map
  Map.centerObject(setExtent, 13);
  Map.addLayer(precipAnnual, {min: 600, max: 615, palette: ['white', 'blue']}, 'Precip Growing', false);
}


// precip/pet = Growing season aridity ------------------------------------------------
if (aridityToAsset == 1 || aridityToDrive == 1) {
  
  // Set time bounds
  var growStart = ee.Date(ee.Number(startYear).format().cat('-04-01'));  //(7) Corn/Soybeans: -04-01, Wheat: -09-15
  var growEnd = ee.Date(ee.Number(endYear).format().cat('-10-31'));  //(8) Corn: -10-31, Soybeans: -11-15, Wheat: -07-01
  print(growStart, "annual aridity start");
  print(growEnd, "annual aridity end");
  
  // Load daily precip and PET (mm/day)
  var daily = ee.ImageCollection('IDAHO_EPSCOR/GRIDMET')
    .select('pr','eto')  // eto = grass reference evapotranspiration
    .filterDate(growStart, growEnd);
  
  // Define region
  var region = setExtent.geometry().bounds();
  
  // Sum both bands, reproject before clipping
  var seasonal = daily.sum()
    .toFloat()
    .clip(region);

  // Compute aridity index: precip / PET
  var aridity = seasonal.select('pr')
    .divide(seasonal.select('eto'))
    .rename('aridity');

  print(aridity, 'Aridity image');

  // Optional: Validate if aridity data exists in export region
  var test = aridity.reduceRegion({
    reducer: ee.Reducer.mean(),
    geometry: region,
    scale: 4000,
    maxPixels: 1e9
  });
  print('Mean aridity over region:', test);

  // Define export names
  var descript = ee.Number(endYear).format().cat('_Aridity_GrowSeason_BARC').cat(crop).cat(time);
  var assetID = ee.String(assetFolder).cat(ee.Number(endYear).format()).cat('_Aridity_GrowSeason_BARC').cat(crop).cat(time);

  // Export to Asset
  if (aridityToAsset > 0) {
    Export.image.toAsset({
      image: aridity,
      description: descript.getInfo(),
      assetId: assetID.getInfo(),
      scale: 4000,
      region: region,
      pyramidingPolicy: {'.default': 'mean'},
      maxPixels: 1e9
    });
  }

  // Export to Drive
  if (aridityToDrive > 0) {
    Export.image.toDrive({
      image: aridity,
      description: descript.getInfo(),
      scale: gridmetScaleDrive,
      region: region,
      crs: outputCRS,
      folder: gDriveFolder,
      maxPixels: 1e9
    });
  }

  // Visualize
  Map.centerObject(setExtent, 13);
  Map.addLayer(aridity, {min: 0.67, max: 0.71, palette: ['brown', 'orange', 'yellow']}, 'Aridity Growing', false);
}
 
  // LANDSAT 9 LST MEDIAN ------------------------------------------------
 
 // Function to mask clouds and shadows in Landsat 9 images
function maskClouds(image) {
  var qaPixel = image.select('QA_PIXEL'); // Select QA_PIXEL band

  // Bitmasks for clouds and cloud shadows
  var cloudBitMask = 1 << 3;  // Cloud bit
  var shadowBitMask = 1 << 4; // Cloud shadow bit

  // Create a mask where both cloud and shadow bits are 0 (clear pixels)
  var mask = qaPixel.bitwiseAnd(cloudBitMask).eq(0)
             .and(qaPixel.bitwiseAnd(shadowBitMask).eq(0));

  // Apply the mask and return the masked image
  return image.updateMask(mask);
}
 
  if (Landsat_LSTToAsset == 1 || Landsat_LSTToDrive == 1){

  var bandNames = ee.List(['ST_B10']);
  var compositeStart = ee.Date(ee.Number(startYear).format().cat('-04-01')); //(9) Corn -04-01, Soybeans -04-01, Wheat -09-15
  var compositeEnd = ee.Date(ee.Number(endYear).format().cat('-10-31')); //(10) Corn -10-31, Soybeans -11-15 , Wheat -07-01
  print(compositeStart, "landsat LST start");
  print(compositeEnd, "landsat LST end");
 // Choose collection based on year
  var collectionID = ee.String(
  ee.Number(startYear).lt(2022)
    ? 'LANDSAT/LC08/C02/T1_L2'   // Landsat 8
    : 'LANDSAT/LC09/C02/T1_L2'   // Landsat 9
);

  var collection = ee.ImageCollection(collectionID)
    .filterDate(compositeStart, compositeEnd)
    .map(maskClouds)
    .select(bandNames)
    .filterBounds(setExtent);

var addGreenTimeBands = function(image) {
    return image.clip(setExtent)
    .addBands(image.expression(
      'LST * scale_factor + offset', {
        'LST': image.select('ST_B10'),
        'scale_factor'  : 0.00341802, // band scale factor
        'offset' : 149, // offset
      }).rename('LST_100m_median'))  
    // system time
    .addBands(image.metadata('system:time_start').rename("time"));
  };

// apply functions over the image collection: t2
var collection1 = collection.map(addGreenTimeBands);
var LST_median_Growing_raw = collection1.select('LST_100m_median').median().clip(setExtent).toFloat(); // median 


// Interpolate missing pixels using a 3x3 focal mean (90m)
var interpolated = LST_median_Growing_raw.unmask(0); // Temporarily fill for smoothing
var smoothed = interpolated.focal_mean(90, 'circle', 'meters');  // 90m radius ~ 3 pixels
var filled = smoothed.updateMask(LST_median_Growing_raw.mask().clip(setExtent).not())  // Only apply to missing pixels
                     .blend(LST_median_Growing_raw); // Combine with original values

// Final filled result stored in this variable
var LST_median_Growing = filled;

// Compute mean and stdDev over the region
var meanStdDict = LST_median_Growing.reduceRegion({
  reducer: ee.Reducer.mean().combine({
    reducer2: ee.Reducer.stdDev(),
    sharedInputs: true
  }),
  geometry: setExtent,
  scale: 100,
  maxPixels: 1e13,
  bestEffort: true
});

// Extract mean and stdDev
var meanLST = ee.Number(meanStdDict.get('LST_100m_median_mean'));
var stdDevLST = ee.Number(meanStdDict.get('LST_100m_median_stdDev'));

// Normalize using z-score: (x - mean) / stdDev
var LST_median_Growing_zscore = LST_median_Growing
  .subtract(meanLST)
  .divide(stdDevLST);


    // make export variables
    var descript = ee.Number(endYear).format().cat('_LST_median_Growing_BARC').cat(crop).cat(time);
    var assetID = ee.String(assetFolder).cat(ee.Number(endYear).format()).cat('_LST_median_Growing_BARC').cat(crop).cat(time);
   
    if(Landsat_LSTToAsset > 0) {
      Export.image.toAsset({
        image: LST_median_Growing_zscore,
        description: descript.getInfo(),
        assetId: assetID.getInfo(),
        scale: 100, // changed from 1000 to 100 based on Landsat 9
        region: setExtent.geometry().bounds(),
        pyramidingPolicy: {'.default':'mean'},
        maxPixels: 500000000
      });
    }  
 
    // and to drive
    if(Landsat_LSTToDrive > 0) {
      Export.image.toDrive({
        image: LST_median_Growing_zscore,
        description: descript.getInfo(),
        scale: 100,
        region: setExtent.geometry().bounds(),
        crs: outputCRS,
        folder: gDriveFolder,
        maxPixels: 500000000
      });
    }  
   
    // visualize
    Map.centerObject(setExtent, 13);
    Map.addLayer(LST_median_Growing_zscore, {min:0, max: 1, palette: ['brown', 'orange', 'yellow']}, 'LST_median_Growing', false);
  }

// LANDSAT 9 LST RANGE ------------------------------------------------

if (Landsat_LSTToAsset == 1 || Landsat_LSTToDrive == 1) {

  // Step 1: Calculate LST max and min during growing season
  var LST_max_Growing = collection1.select('LST_100m_median').max();
  var LST_min_Growing = collection1.select('LST_100m_median').min();  

  // Step 2: Compute raw range (max - min) and clip
  var LST_range_Growing_raw = LST_max_Growing
    .subtract(LST_min_Growing)
    .clip(setExtent)
    .toFloat();

  // Step 3: Create a mask for AOI (to only interpolate inside AOI)
  var aoiMask = ee.Image.constant(1).clip(setExtent).mask();  // 1 inside AOI, null outside

  // Step 4: Interpolate missing pixels inside AOI using a focal median
  var interpolated = LST_range_Growing_raw
    .focal_median({radius: 50, units: 'pixels', kernelType: 'circle'})
    .updateMask(aoiMask);

  // Step 5: Fill missing values in raw range with interpolated ones
  var LST_range_Growing_filled = LST_range_Growing_raw
    .unmask(interpolated)
    .updateMask(aoiMask);  // Final safety mask to prevent values outside AOI

  // Step 6: Rename for clarity before reducing region
  var LST_range_Growing = LST_range_Growing_filled.rename('LST_100m_range');

  // Step 7: Calculate mean and stdDev for z-score normalization
  var meanStdDict = LST_range_Growing.reduceRegion({
    reducer: ee.Reducer.mean().combine({
      reducer2: ee.Reducer.stdDev(),
      sharedInputs: true
    }),
    geometry: setExtent,
    scale: 100,
    maxPixels: 1e13,
    bestEffort: true
  });

  var meanLST_R = ee.Number(meanStdDict.get('LST_100m_range_mean'));
  var stdDevLST_R = ee.Number(meanStdDict.get('LST_100m_range_stdDev'));

  // Normalize using z-score
  var LST_range_Growing_zscore = LST_range_Growing
    .subtract(meanLST_R)
    .divide(stdDevLST_R)
    .rename('LST_100m_range_zscore');

}

    // make export variables
    var descript = ee.Number(endYear).format().cat('_LST_range_Growing_BARC').cat(crop).cat(time);
    var assetID = ee.String(assetFolder).cat(ee.Number(endYear).format()).cat('_LST_range_Growing_BARC').cat(crop).cat(time);
   
    if(Landsat_LSTToAsset > 0) {
      Export.image.toAsset({
        image: LST_range_Growing_zscore,
        description: descript.getInfo(),
        assetId: assetID.getInfo(),
        scale: 100, // changed to 100 from 1000 for Landsat
        region: setExtent.geometry().bounds(),
        maxPixels: 500000000
      })
    }  
 
    // and to drive
    if(Landsat_LSTToDrive > 0) {
      Export.image.toDrive({
        image: LST_range_Growing_zscore,
        description: descript.getInfo(),
        scale: 100,
        region: setExtent.geometry().bounds(),
        crs: outputCRS,
        folder: gDriveFolder,
        maxPixels: 500000000
      })
    }  
   
    // visualize
    Map.centerObject(setExtent, 13);
    Map.addLayer(LST_range_Growing_zscore, {min:0, max:1, palette: ['brown', 'orange', 'yellow']}, 'LST Range Growing', false)
  });


 // */
/*
// LEGEND 
// Creates a color bar thumbnail image for the legend from the given color palette
function makeColorBarParams(palette) {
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
var legendTitle = ui.Label({
  value: 'Legend',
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

// Define the color palette (17 colors in total)
var palette = ['brown', 'orange', 'yellow'];

// Create a thumbnail for the legend with each box representing a color
var thumbnail = ui.Thumbnail({
  image: ee.Image.pixelLonLat().select('latitude').int(),
  params: makeColorBarParams(palette),
  style: {
    position: 'bottom-center',
    stretch: 'vertical',
    margin: '0px 8px',
    maxHeight: '200px',
    border: '2px solid black'  // Add a black border around the color bar
  }});

// Add the thumbnail to the legend
legendpos.add(thumbnail);

// Add text on the bottom of the legend
legendpos.add(ui.Label('Min'));

// Add the legend to the map
Map.add(legendpos);

// LEGEND 2 for Precip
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
  value: 'Precipitation Legend',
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

// Define the color palette (17 colors in total)
var palette2 = ['white', 'blue'];

// Create a thumbnail for the legend with each box representing a color
var thumbnail2 = ui.Thumbnail({
  image: ee.Image.pixelLonLat().select('latitude').int(),
  params: makeColorBarParams2(palette2),
  style: {position: 'bottom-center', stretch: 'vertical', margin: '0px 8px', maxHeight: '200px', border: '2px solid black'}
});

// Add the thumbnail to the legend
legendpos2.add(thumbnail2);

// Add text on the bottom of the legend
legendpos2.add(ui.Label('Min'));

// Add the legend to the map
Map.add(legendpos2);
*/
