// Submit a heatmap request, then poll until FortyGuard has finished it
const BASE = 'https://api.fortyguard.com/v1';
const headers = {
  'api-key': process.env.FORTYGUARD_API_KEY, // read from .env, never hard-coded
  'Content-Type': 'application/json',
};

// A small area in downtown Phoenix. GeoJSON order is [longitude, latitude],
// and the first and last points must match to close the shape
// A small area in downtown Los Angeles, as [longitude, latitude]
const area = [
  [-118.255, 34.045], [-118.245, 34.045], [-118.245, 34.053],
  [-118.255, 34.053], [-118.255, 34.045], // same as the first point to close it
];

// Wrapper so API errors are printed instead of failing silently
async function api(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status}: ${text}`); // useful for your feedback
  return JSON.parse(text);
}

// Step 1: submit the job and get its ID
const job = await api('/heatmap', {
  method: 'POST',
  body: JSON.stringify({
    polygon_aoi: {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {},
        geometry: { type: 'Polygon', coordinates: [area] } }],
    },
    date_time: { start_date: '2022-01-20', filter_type: 3 }, // one full day
    granularity: 100, // tile size in metres
  }),
});
const id = job.data.activity_id;
console.log('Submitted:', id);

// Step 2: check every 5 seconds, giving up after about 5 minutes
for (let attempt = 1; attempt <= 60; attempt++) {
  await new Promise((resolve) => setTimeout(resolve, 5000));
  const { data } = await api(`/status/${id}`);
      // Print only the summary numbers, not the long chart arrays
    console.log(data.result.stats_data.temperature_stats);

  if (data.status === 'Completed') {
    console.log(data.result.stats_data); // temperature summary

     // Save the map tiles as GeoJSON so you can inspect or plot them
    const { writeFile } = await import('node:fs/promises');
    await writeFile('result.geojson', JSON.stringify(data.result.map_data, null, 2));
    console.log('Saved result.geojson');
    break;
  }
  if (data.status === 'Failed') {
    console.error(data);
    break;
  }
}