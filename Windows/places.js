'use strict';

const japaneseScript = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const latinName = value => /[\p{Script=Latin}]/u.test(value ?? '') && !japaneseScript.test(value);
const placeAttribution = {
  osm: ['© OpenStreetMap contributors / Photon', 'https://www.openstreetmap.org/copyright'],
  wikipedia: ['ウィキペディア', 'https://ja.wikipedia.org/']
};

async function placeData(base, params, signal) {
  const url = new URL(base);
  url.search = new URLSearchParams(params);
  const response = await fetch(url, {signal});
  if (!response.ok) throw new Error('地名検索サービスに接続できませんでした。');
  return response.json();
}

async function osmPlaces(query, signal) {
  const search = lang => placeData('https://photon.komoot.io/api/', {q:query,lang,limit:12}, signal);
  const [local, translated] = await Promise.allSettled([search('default'), search('en')]);
  if (local.status === 'rejected') throw local.reason;
  const key = ({osm_type,osm_id}) => osm_type+':'+osm_id;
  const english = new Map((translated.value?.features ?? []).map(({properties:p}) => [key(p),p]));
  return (local.value.features ?? []).flatMap(({properties:p,geometry}) => {
    const name = p.name || p.city || p.state;
    if (!(p.countrycode === 'JP' ? japaneseScript : kana).test(name ?? '')) return [];
    const [lon,lat] = geometry.coordinates;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    const en = english.get(key(p));
    const unique = parts => [...new Set(parts.filter(Boolean))];
    return [{
      name,lat,lon,countryCode:p.countrycode,source:'osm',area:p.state || p.city || '',
      region:unique([p.state,p.city,p.countrycode === 'JP' ? '' : p.country]).filter(v => japaneseScript.test(v)).join(' '),
      english:latinName(en?.name) ? en.name : '',
      englishArea:unique([en?.state,en?.city,en?.country]).filter(latinName).join(', ')
    }];
  });
}

async function wikipediaPlaces(query, signal) {
  const fromEnglish = latinName(query);
  const language = fromEnglish ? 'en' : 'ja';
  const data = await placeData('https://'+language+'.wikipedia.org/w/api.php', {
    action:'query',generator:'search',gsrsearch:'intitle:'+query.replaceAll('"',''),
    gsrlimit:10,gsrnamespace:0,prop:'coordinates|langlinks',lllang:fromEnglish ? 'ja' : 'en',
    format:'json',formatversion:2,origin:'*'
  }, signal);
  const clean = title => (title ?? '').replace(/\s+\(.+\)$/u,'');
  return (data.query?.pages ?? []).sort((a,b) => a.index-b.index).flatMap(page => {
    const coords = page.coordinates?.find(c => c.primary && c.globe === 'earth');
    const alt = page.langlinks?.[0]?.title;
    const name = clean(fromEnglish ? alt : page.title);
    if (!coords || !japaneseScript.test(name)) return [];
    const english = clean(fromEnglish ? page.title : alt);
    return [{name,lat:coords.lat,lon:coords.lon,region:'',english:latinName(english) ? english : '',source:'wikipedia'}];
  });
}

async function findPlaces(query, signal) {
  const [osm,wiki] = await Promise.allSettled([osmPlaces(query,signal),wikipediaPlaces(query,signal)]);
  if (osm.status === 'rejected' && wiki.status === 'rejected') throw osm.reason;
  const wikiMatches = wiki.value ?? [];
  const exact = ({name,english}) => [name,english].some(value => value.toLowerCase() === query.toLowerCase());
  return [...wikiMatches.filter(exact),...(osm.value ?? []),...wikiMatches.filter(item => !exact(item))];
}

function mergePlaces(items) {
  const merged = [];
  for (const item of items) {
    const duplicate = merged.find(existing => existing.name === item.name &&
      Math.hypot(existing.lat-item.lat,existing.lon-item.lon) < .035);
    if (!duplicate) merged.push({...item});
    else {
      if (!duplicate.english && item.english) {
        duplicate.english = item.english;
        duplicate.englishSource = item.source;
      }
      for (const field of ['area','region','englishArea','countryCode']) {
        if (!duplicate[field] && item[field]) duplicate[field] = item[field];
      }
    }
  }
  return merged.slice(0,12);
}
