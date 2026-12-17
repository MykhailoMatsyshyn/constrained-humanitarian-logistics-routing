// Query 1: Lviv boundary only (lightweight, no node geometry).
export const BOUNDARY_QUERY = `[out:json][timeout:30];relation(2032280);out geom;`;

// Hospitals (ways + relations) — separate from general restriction layers.
export const INFRA_HOSPITALS_QUERY = `[out:json][timeout:60];
(
  way["amenity"="hospital"](49.75,23.9,49.95,24.15);
  relation["amenity"="hospital"](49.75,23.9,49.95,24.15);
  way["healthcare"="hospital"](49.75,23.9,49.95,24.15);
  relation["healthcare"="hospital"](49.75,23.9,49.95,24.15);
);
out center;`;

// Query 2: restriction nodes/ways with full shape (hospitals use INFRA_HOSPITALS_QUERY).
// The shape lets us join split road pieces and find the bridge over them.
export const LAYERS_QUERY = `[out:json][timeout:30];
(
  way["maxheight"](49.75,23.9,49.95,24.15);
  node["barrier"="height_restrictor"](49.75,23.9,49.95,24.15);
  way["tunnel"]["maxheight"](49.75,23.9,49.95,24.15);
  way["maxweight"](49.75,23.9,49.95,24.15);
  way["maxwidth"](49.75,23.9,49.95,24.15);
);
out geom;`;

// Query 3: road bridges in Lviv (full geometry + tags).
// Bbox is faster than area(); Lviv polygon filter runs client-side in parseBridges.
// Require `layer` to drop minor footbridges and non-structural crossings.
export const BRIDGES_QUERY = `[out:json][timeout:120];
(
  way["bridge"="yes"](49.75,23.87,50.01,24.22);
) -> .all_bridges;
(
  .all_bridges;
  - way.all_bridges["highway"~"steps|construction|corridor|platform|elevator|footway|cycleway|bridleway|escape|path|track|road"];
) -> .no_road_garbage;
(
  .no_road_garbage;
  - way.no_road_garbage["railway"];
) -> .no_trains;
(
  .no_trains;
  - way.no_trains["man_made"];
) -> .no_pipelines;
(
  way.no_pipelines["layer"];
);
out body;
>;
out skel qt;`;

// Query 4: Lviv highways with maxweight / maxaxleload (full geometry for map lines).
// Excludes railway and pedestrian infrastructure.
export const WEIGHT_WAYS_QUERY = `[out:json][timeout:120];
(
  way["highway"]["maxweight"](49.75,23.87,50.01,24.22);
  way["highway"]["maxaxleload"](49.75,23.87,50.01,24.22);
) -> .all_weight;
(
  .all_weight;
  - way.all_weight["highway"~"steps|construction|corridor|platform|elevator|footway|cycleway|bridleway|escape|path|track|road"];
) -> .no_ped;
(
  .no_ped;
  - way.no_ped["railway"];
);
out body;
>;
out skel qt;`;

// Fixed OSM way IDs — width limits (Lviv).
export const WIDTH_LIMIT_WAYS_QUERY = `[out:json][timeout:30];
(
  way(id:32847602,1392978377,1394930468,333067751);
);
out body;
>;
out skel qt;`;

// Fixed OSM way IDs — height limits (Lviv).
export const HEIGHT_LIMIT_WAYS_QUERY = `[out:json][timeout:30];
(
  way(id:151377185,158551378,333067751,362663143,370794638,
         467421759,481469884,507421153,520860783,629391323,
         629391324,760193630,797363164,832242066,842244278,
         867721911,952480752,1078872785,1087788971,1138166750,
         1220156335,1221616062,1441575820,1486049767);
);
out body;
>;
out skel qt;`;

// Traffic signals in Lviv (bbox aligned with other heavy layers).
export const TRAFFIC_SIGNALS_QUERY = `[out:json][timeout:60];
(
  node["highway"="traffic_signals"](49.75,23.87,50.01,24.22);
);
out body;
>;
out skel qt;`;
