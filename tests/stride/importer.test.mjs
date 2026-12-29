import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { activitiesFromCsv, parseCsv, parseExportDate, readArchive, sportTypeOf } from '../../js/importer.js';
import { readZip } from '../../js/zip.js';

const EN = [
  'Activity ID,Activity Date,Activity Name,Activity Type,Activity Description,Elapsed Time,Distance,Max Heart Rate,Relative Effort,Commute,Activity Private Note,Activity Gear,Filename,Athlete Weight,Bike Weight,Elapsed Time,Moving Time,Distance,Max Speed,Average Speed,Elevation Gain,Average Heart Rate,Average Watts',
  '1001,"Oct 27, 2026, 8:55:00 AM","Grande boucle, ""exploration""",Run,,3600,10.5,175,40,false,,,activities/1001.fit.gz,70,,3650,3500,10500.0,4.2,3.0,120.5,150,',
  '1002,"Oct 28, 2026, 6:30:00 PM","Sortie\nsoir",Ride,,7200,40.0,160,50,true,,,activities/1002.fit.gz,70,9,7300,7000,40000.0,12.0,5.7,300,140,180',
  '1002,"Oct 28, 2026, 6:30:00 PM",Doublon,Ride,,1,1,1,false,,,,,,1,1,1.0,1,1,1,1,1',
].join('\n');

const FR = [
  "ID de l'activité,Date de l'activité,Nom de l'activité,Type d'activité,Temps écoulé,Distance,Temps de déplacement,Distance,Vitesse moyenne,Dénivelé positif,Fréquence cardiaque moyenne",
  '2001,"27 oct. 2026, 08:55:00",Footing,Course à pied,3600,10.5,3500,"10500,0","3,0","120,5",150',
  '2002,"3 juil. 2025, 18:30:00",Natation du soir,Natation,2400,1.5,2300,1500,0.65,0,',
].join('\n');

test('CSV : guillemets, retours à la ligne et séparateur point-virgule', () => {
  const rows = parseCsv('a;b\n"x;y";"l1\nl2"\n');
  assert.deepEqual(rows, [['a', 'b'], ['x;y', 'l1\nl2']]);
  assert.deepEqual(parseCsv('﻿a,b\r\n1,"2""q"\r\n'), [['a', 'b'], ['1', '2"q']]);
});

test('dates de l’export : anglais, français, ISO, jj/mm/aaaa', () => {
  const ms = Date.UTC(2026, 9, 27, 8, 55, 0);
  assert.equal(parseExportDate('Oct 27, 2026, 8:55:00 AM'), ms);
  assert.equal(parseExportDate('27 oct. 2026, 08:55:00'), ms);
  assert.equal(parseExportDate('2026-10-27 08:55:00'), ms);
  assert.equal(parseExportDate('27/10/2026 08:55:00'), ms);
  assert.equal(parseExportDate('Oct 27, 2026, 8:55:00 PM'), Date.UTC(2026, 9, 27, 20, 55, 0));
  assert.equal(parseExportDate('Dec 1, 2025, 12:05:00 AM'), Date.UTC(2025, 11, 1, 0, 5, 0));
  assert.equal(parseExportDate('3 juil. 2025, 18:30:00'), Date.UTC(2025, 6, 3, 18, 30, 0));
  assert.equal(parseExportDate('3 juin 2025, 18:30:00'), Date.UTC(2025, 5, 3, 18, 30, 0));
  assert.ok(Number.isNaN(parseExportDate('n’importe quoi')));
});

test('types d’activité anglais et français', () => {
  assert.equal(sportTypeOf('Run'), 'Run');
  assert.equal(sportTypeOf('Course à pied'), 'Run');
  assert.equal(sportTypeOf('Trail Run'), 'TrailRun');
  assert.equal(sportTypeOf('Ride'), 'Ride');
  assert.equal(sportTypeOf('Sortie à vélo'), 'Ride');
  assert.equal(sportTypeOf('Virtual Ride'), 'VirtualRide');
  assert.equal(sportTypeOf('Mountain Bike Ride'), 'MountainBikeRide');
  assert.equal(sportTypeOf('Swim'), 'Swim');
  assert.equal(sportTypeOf('Natation'), 'Swim');
  assert.equal(sportTypeOf('Hike'), 'Hike');
  assert.equal(sportTypeOf('Randonnée'), 'Hike');
  assert.equal(sportTypeOf('Marche'), 'Walk');
  assert.equal(sportTypeOf('Weight Training'), 'Weight Training');
});

test('export anglais : colonnes en double, distance en mètres, doublons ignorés', () => {
  const acts = activitiesFromCsv(EN);
  assert.equal(acts.length, 2);
  const [run, ride] = acts;
  assert.equal(run.id, 1001);
  assert.equal(run.name, 'Grande boucle, "exploration"');
  assert.equal(run.sport, 'run');
  assert.equal(run.dist, 10500);
  assert.equal(run.moving, 3500);
  assert.equal(run.hr, 150);
  assert.equal(run.maxHr, 175);
  assert.equal(run.elev, 120.5);
  assert.equal(new Date(run.ts).getHours() >= 0, true);
  assert.equal(ride.sport, 'ride');
  assert.equal(ride.commute, true);
  assert.equal(ride.watts, 180);
  assert.equal(ride.name, 'Sortie\nsoir');
});

test('export français : intitulés et décimales françaises', () => {
  const acts = activitiesFromCsv(FR);
  assert.equal(acts.length, 2);
  assert.equal(acts[0].sport, 'run');
  assert.equal(acts[0].dist, 10500);
  assert.equal(acts[0].speed, 3);
  assert.equal(acts[0].elev, 120.5);
  assert.equal(acts[1].sport, 'swim');
  assert.equal(acts[1].dist, 1500);
});

test('une seule colonne de distance en kilomètres est convertie', () => {
  const acts = activitiesFromCsv('Activity ID,Activity Date,Activity Type,Moving Time,Distance\n5,"Oct 1, 2026, 7:00:00 AM",Run,3000,10.0');
  assert.equal(acts[0].dist, 10000);
});

test('colonnes essentielles introuvables : message explicite', () => {
  assert.throws(() => activitiesFromCsv('foo,bar\n1,2'), /Colonnes introuvables/);
  assert.throws(() => activitiesFromCsv('Activity ID,Activity Date,Activity Type\n1,pas une date,Run'), /Aucune activité lisible/);
});

// ZIP fabriqué à la main (entrées compressées et non compressées)
function zip(files) {
  const parts = [], central = [];
  let offset = 0;
  for (const [name, data, method] of files) {
    const nameBuf = Buffer.from(name);
    const body = method === 8 ? deflateRawSync(data) : data;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(method, 8); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBuf.length, 26);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(method, 10); cd.writeUInt32LE(body.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(nameBuf.length, 28); cd.writeUInt32LE(offset, 42);
    parts.push(local, nameBuf, body);
    central.push(cd, nameBuf);
    offset += 30 + nameBuf.length + body.length;
  }
  const cdBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cdBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cdBuf, end]);
}

test('ZIP : lecture d’entrées compressées et stockées', async () => {
  const buf = zip([['activities/1.gpx', Buffer.from('<gpx/>'), 0], ['activities.csv', Buffer.from(EN), 8]]);
  const entries = await readZip(new Blob([buf]));
  assert.deepEqual(entries.map((e) => e.name), ['activities/1.gpx', 'activities.csv']);
  assert.equal(Buffer.from(await entries[0].read()).toString(), '<gpx/>');
  assert.equal(Buffer.from(await entries[1].read()).toString(), EN);
});

test('archive complète : activities.csv trouvé, sinon erreur claire', async () => {
  const good = new File([zip([['activities.csv', Buffer.from(EN), 8]])], 'export_123.zip');
  assert.equal((await readArchive(good)).length, 2);
  const csv = new File([EN], 'activities.csv');
  assert.equal((await readArchive(csv)).length, 2);
  const bad = new File([zip([['profile.csv', Buffer.from('a'), 0]])], 'export.zip');
  await assert.rejects(() => readArchive(bad), /activities\.csv est introuvable/);
  await assert.rejects(() => readZip(new Blob([Buffer.from('pas un zip')])), /illisible/);
});
