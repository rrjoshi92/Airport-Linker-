const fs = require('fs');
const path = require('path');
const https = require('https');

function fetchFlightPlan(simbriefId) {
  return new Promise((resolve, reject) => {
    const url = `https://www.simbrief.com/api/xml.fetcher.php?userid=${simbriefId}&json=1`;
    https.get(url, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve({
            departure: json.origin.icao_code,
            arrival: json.destination.icao_code
          });
        } catch (e) { reject(new Error('Failed to parse SimBrief response')); }
      });
    }).on('error', () => reject(new Error('Failed to fetch from SimBrief')));
  });
}

function isJunction(p) {
  try { return fs.lstatSync(p).isSymbolicLink(); } catch { return false; }
}

function getJunctionTarget(p) {
  try { return fs.readlinkSync(p); } catch { return null; }
}

function findAirportFolder(addonPath, icao) {
  if (!fs.existsSync(addonPath)) return null;
  const entries = fs.readdirSync(addonPath);
  // Match folder containing the ICAO code (case-insensitive)
  const match = entries.find(e => e.toUpperCase().includes(icao.toUpperCase()));
  return match ? path.join(addonPath, match) : null;
}

function syncAirportLinks(communityFolder, addonAirportsFolder, departure, arrival) {
  const needed = [departure, arrival];
  const removed = [];
  const added = [];

  // Remove existing airport junctions that are NOT in the needed list
  const communityEntries = fs.readdirSync(communityFolder);
  for (const entry of communityEntries) {
    const fullPath = path.join(communityFolder, entry);
    if (!isJunction(fullPath)) continue;
    const target = getJunctionTarget(fullPath);
    if (!target) continue;
    // Only manage links pointing into the addon airports folder
    const normalTarget = path.resolve(target);
    const normalAddon = path.resolve(addonAirportsFolder);
    if (!normalTarget.toLowerCase().startsWith(normalAddon.toLowerCase())) continue;
    // This is an airport link we manage — check if still needed
    const stillNeeded = needed.some(icao => entry.toUpperCase().includes(icao.toUpperCase()));
    if (!stillNeeded) {
      fs.unlinkSync(fullPath);
      removed.push(entry);
    }
  }

  // Add junctions for needed airports
  for (const icao of needed) {
    const srcFolder = findAirportFolder(addonAirportsFolder, icao);
    if (!srcFolder) continue;
    const linkName = path.basename(srcFolder);
    const linkPath = path.join(communityFolder, linkName);
    if (fs.existsSync(linkPath)) continue; // already linked
    fs.symlinkSync(srcFolder, linkPath, 'junction');
    added.push(linkName);
  }

  return { departure, arrival, added, removed };
}

module.exports = { fetchFlightPlan, syncAirportLinks };
