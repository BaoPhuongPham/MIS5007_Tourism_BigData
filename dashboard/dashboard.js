'use strict';

const $ = id => document.getElementById(id);
const {daily, destinations, hourlyPoints, events} = window.TOURISM_DATA;
const hourly = window.TOURISM_HOURLY = Object.create(null);
const availableHourly = new Set(hourlyPoints.map(String));
const hourlyRequests = new Map();
const dates = [...new Set(daily.map(row => row[0]))].sort();
const number = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 1});
const format = value => value == null ? '—' : number.format(value);
const displayDate = value => value.split('-').reverse().join('/');
const riskClass = {'An toàn': 'good', 'Thận trọng': 'watch', 'Rủi ro cao': 'danger'};
const riskColor = {'An toàn': '#3c7355', 'Thận trọng': '#ab792f', 'Rủi ro cao': '#795022'};
const hourFlags = [['PM2.5 > 35 µg/m³', 1], ['UV ≥ 8', 2], ['Mưa > 2 mm hoặc gió giật > 40 km/h', 4]];
const penaltyLabels = ['Thiên tai', 'Mưa/gió', 'PM2.5', 'Nhiệt độ cực đoan'];
const DAY = 86400000;
let selected = [];
let detailPoint;
let weatherSeries;

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function pointButton(row) {
  const button = element('button', destinations[row[1]][0], 'link-button');
  button.type = 'button';
  button.addEventListener('click', () => details(row));
  return button;
}

function reasons(row) {
  const penalties = row[10].map((value, i) => value > 0 && penaltyLabels[i] + ' −' + format(value)).filter(Boolean);
  return penalties.length ? penalties.join(' · ') : 'Không bị trừ điểm theo tiêu chí đồ án.';
}

function warnings(row) {
  const flags = row[10].flatMap((value, i) => value > 0 && (i !== 2 || row[3] > 35) ? [penaltyLabels[i]] : []);
  if (row[11] >= 8) flags.push('UV cao');
  return flags;
}

function inScope(province, type) {
  return (!$('province').value || province === $('province').value)
    && (!$('type').value || type === $('type').value);
}

function mean(values) {
  const valid = values.filter(Number.isFinite);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null;
}

const map = window.L?.map('map', {scrollWheelZoom: false}).setView([16, 106], 5);
const markerLayer = map && L.layerGroup().addTo(map);
if (map) {
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  }).addTo(map);
} else {
  $('map').classList.add('unavailable');
  $('map').textContent = 'Bản đồ nền không tải được. Bạn vẫn có thể mở chi tiết từ danh sách điểm đến.';
}

function renderOverview() {
  const date = $('date').value;
  $('selected-day').textContent = date ? displayDate(date) : 'Chưa chọn ngày';
  const alerts = selected.filter(row => warnings(row).length);
  const temp = mean(selected.map(row => row[7]));
  const rain = mean(selected.map(row => row[8]));
  $('count').textContent = format(selected.length);
  $('temperature').textContent = temp == null ? '—' : format(temp) + ' °C';
  $('rain').textContent = rain == null ? '—' : format(rain) + ' mm';
  $('warnings').textContent = format(alerts.length);
  const list = alerts.length ? alerts.map(row => {
    const item = document.createElement('li');
    item.append(pointButton(row), document.createTextNode(' · ' + warnings(row).join(', ')));
    return item;
  }) : [element('li', 'Không có cảnh báo trong kết quả đang xem.')];
  $('alert-list').replaceChildren(...list);
  const byPoint = new Map(selected.map(row => [String(row[1]), row]));
  const points = Object.entries(destinations).filter(([, point]) => inScope(point[1], point[2]));
  $('map-points').replaceChildren(...points.map(([id, [name]]) =>
    byPoint.has(id) ? pointButton(byPoint.get(id)) : element('span', name + ' · Chưa có điểm xếp hạng')
  ));

  if (!map) return;
  markerLayer.clearLayers();
  const coordinates = [];
  for (const [id, [name, , , lat, lon]] of points) {
    const row = byPoint.get(id);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    coordinates.push([lat, lon]);
    const popup = document.createElement('div');
    const weather = row
      ? format(row[7]) + ' °C · ' + format(row[8]) + ' mm · ' + row[4]
      : 'Chưa có điểm xếp hạng trong ngày này.';
    popup.append(element('strong', name), element('p', weather));
    if (row) popup.append(pointButton(row));
    L.circleMarker([lat, lon], {
      radius: 7, color: '#fff', weight: 2, fillColor: row ? riskColor[row[4]] : '#657069', fillOpacity: 1,
    }).bindPopup(popup).addTo(markerLayer);
  }
  if (coordinates.length) map.fitBounds(coordinates, {padding: [35, 35], maxZoom: 12, animate: false});
}

function renderEvents() {
  const day = $('date').value;
  const visible = events.filter(event => !$('disaster-day').checked
    || (day && event.start.slice(0, 10) <= day && day <= event.end.slice(0, 10)));
  $('event-list').replaceChildren(...visible.map(event => {
    const card = element('article', '', 'event');
    const level = {Red: 'Đỏ', Orange: 'Cam', Green: 'Xanh'}[event.level] || event.level || 'Chưa rõ';
    const color = {Red: 'danger', Orange: 'watch', Green: 'good'}[event.level] || '';
    const title = element('h4', event.name);
    title.append(element('span', level, 'badge ' + color));
    const kind = {TC: 'Bão nhiệt đới', FL: 'Lũ lụt', WF: 'Cháy rừng', DR: 'Hạn hán'}[event.type] || event.type;
    const affected = selected.filter(row => row[5] === event.name);
    const areas = [...new Set(affected.map(row => destinations[row[1]][1]))];
    const dateTime = value => displayDate(value.slice(0, 10)) + ' ' + value.slice(11, 16);
    card.append(title,
      element('p', kind + ' · ' + dateTime(event.start) + ' – ' + dateTime(event.end) + ' (thời gian nguồn)'),
      element('p', 'Vùng được GDACS báo cáo · ' + event.region),
      element('p', affected.length
        ? affected.length + ' điểm được gắn cờ trong bộ lọc ngày · ' + areas.join(', ')
        : 'Không có điểm được gắn cờ cho sự kiện này trong bộ lọc ngày.'));
    if (event.report?.startsWith('https://www.gdacs.org/')) {
      const link = element('a', 'Xem báo cáo GDACS');
      link.href = event.report;
      card.append(link);
    }
    return card;
  }));
  if (!visible.length) $('event-list').append(element('p', 'Không có sự kiện GDACS trong phạm vi đã chọn.'));
}

function details(row) {
  const [name, province, type] = destinations[row[1]];
  detailPoint = row[1];
  $('detail-name').textContent = name;
  $('detail-meta').textContent = [province, type, row[4], format(row[2]) + '/100'].join(' · ');
  $('detail-weather').textContent = [format(row[7]) + ' °C', format(row[8]) + ' mm mưa',
    'PM2.5 ' + format(row[3]) + ' µg/m³', 'UV tối đa ' + format(row[11]),
    'Gió giật tối đa ' + format(row[12]) + ' km/h'].join(' · ');
  $('detail-disaster').textContent = row[5] || 'Không có cờ ảnh hưởng thiên tai trong dữ liệu ngày này.';
  $('detail-reason').textContent = reasons(row);
  $('detail-action').textContent = row[6];
  $('detail').showModal();
}

function renderDay() {
  const date = $('date').value;
  selected = daily.filter(row => row[0] === date && inScope(...destinations[row[1]].slice(1, 3)))
    .sort((a, b) => b[2] - a[2] || (a[3] ?? Infinity) - (b[3] ?? Infinity) || a[1] - b[1]);
  $('ranking-date').textContent = date
    ? displayDate(date) + ' · Hạng từ pipeline tính trong từng loại hình, trước khi lọc khu vực.'
    : 'Chọn ngày để xem kết quả.';
  $('empty').hidden = selected.length > 0;
  $('results').hidden = selected.length === 0;
  $('download').disabled = selected.length === 0;

  const body = $('results').tBodies[0];
  body.replaceChildren();
  for (const row of selected) {
    const tr = body.insertRow();
    const [, province, type] = destinations[row[1]];
    tr.insertCell().append(pointButton(row), element('small', province + ' · ' + type));
    tr.insertCell().textContent = format(row[9]);
    tr.insertCell().textContent = format(row[2]);
    tr.insertCell().append(element('span', row[4], 'badge ' + riskClass[row[4]]));
    tr.insertCell().append(element('div', row[6]), element('small',
      reasons(row) + (row[11] >= 8 ? ' · UV cao' : '') + (row[5] ? ' · ' + row[5] : '')));
  }
  renderOverview();
  renderEvents();
}

function weatherSelection() {
  const day = $('date').value;
  const point = $('weather-point').value;
  if (!day || !point) return null;
  const end = Date.parse(day + 'T00:00:00Z');
  if (!Number.isFinite(end)) return null;
  const byDay = $('granularity').value === 'day';
  const start = byDay ? Math.max(end - 6 * DAY, Date.parse(dates[0] + 'T00:00:00Z')) : end;
  return {point, start, end, byDay};
}

const isoDay = timestamp => new Date(timestamp).toISOString().slice(0, 10);

function aggregateDay(hours) {
  return [0, 1].map(metric => {
    const values = Array.from({length: 24}, (_, hour) => hours?.[hour]?.[metric]);
    if (!values.every(Number.isFinite)) return null;
    const sum = values.reduce((total, value) => total + value, 0);
    return metric === 0 ? sum / 24 : sum;
  });
}

function weatherRows(selection) {
  if (!selection) return [];
  const {point, start, end, byDay} = selection;
  const rows = [];
  for (let timestamp = start; timestamp <= end; timestamp += DAY) {
    const day = isoDay(timestamp);
    const local = hourly[point]?.[day];
    if (byDay) {
      rows.push([day.slice(5).split('-').reverse().join('/'), aggregateDay(local)]);
    } else {
      for (let hour = 0; hour < 24; hour++) {
        rows.push([hour + 'h', local?.[hour] || [null, null]]);
      }
    }
  }
  return rows;
}

function chart(id, rows, metric) {
  const canvas = $(id);
  const {width, height} = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  ctx.font = '12px system-ui';
  ctx.fillStyle = '#5d616b';
  const left = 34, top = 10, right = width - 18, bottom = height - 27;
  const values = rows.map(([, local]) => local[metric]).filter(Number.isFinite);
  if (!values.length) {
    ctx.textAlign = 'center';
    ctx.fillText('Không có dữ liệu', width / 2, height / 2);
    return;
  }

  const low = metric === 0 ? Math.floor(Math.min(...values) / 5) * 5 : 0;
  const high = Math.max(low + 4, Math.ceil(Math.max(...values) / 4) * 4);
  const x = index => left + index / Math.max(1, rows.length - 1) * (right - left);
  const y = value => bottom - (value - low) / (high - low) * (bottom - top);

  for (let i = 0; i <= 4; i++) {
    const tick = low + (high - low) * i / 4;
    ctx.strokeStyle = '#ece8e4';
    ctx.beginPath();
    ctx.moveTo(left, y(tick));
    ctx.lineTo(right, y(tick));
    ctx.stroke();
    ctx.fillText(format(tick), 0, y(tick) + 4);
  }
  ctx.textAlign = 'center';
  const step = rows.length > 7 ? (width < 400 ? 6 : 4) : (width < 300 ? 2 : 1);
  rows.forEach(([label], index) => {
    if (index % step === 0 || (rows.length > 7 && index === rows.length - 1)) {
      ctx.fillText(label, x(index), height - 7);
    }
  });

  ctx.strokeStyle = '#28624c';
  ctx.fillStyle = '#28624c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  let connected = false;
  rows.forEach((row, index) => {
    const value = row[1][metric];
    if (Number.isFinite(value)) {
      if (connected) ctx.lineTo(x(index), y(value));
      else ctx.moveTo(x(index), y(value));
      connected = true;
    } else {
      connected = false;
    }
  });
  ctx.stroke();
  rows.forEach((row, index) => {
    const value = row[1][metric];
    if (!Number.isFinite(value)) return;
    ctx.beginPath();
    ctx.arc(x(index), y(value), 2.4, 0, 2 * Math.PI);
    ctx.fill();
  });
}

function drawCharts() {
  chart('weather-temp', weatherSeries, 0);
  chart('weather-rain', weatherSeries, 1);
}

function renderHourly(selection) {
  const flags = $('hour-flags');
  const values = $('hour-values').tBodies[0];
  flags.replaceChildren();
  values.replaceChildren();
  const day = selection && isoDay(selection.end);
  const hours = day && hourly[selection.point]?.[day];
  $('hour-period').textContent = hours
    ? destinations[selection.point][0] + ' · ' + displayDate(day) + ' · UTC+7'
    : 'Không có dữ liệu theo giờ cho bộ lọc hiện tại.';
  if (!hours) return;

  const table = element('table', '', 'heatmap');
  table.setAttribute('aria-label', 'Cờ môi trường theo giờ Việt Nam');
  const heading = table.createTHead().insertRow();
  heading.append(element('th', 'Ngưỡng đồ án'));
  const body = table.createTBody();
  const flagRows = hourFlags.map(([label]) => {
    const row = body.insertRow();
    const th = element('th', label);
    th.scope = 'row';
    row.append(th);
    return row;
  });
  for (const [hour, record] of hours.entries()) {
    const label = String(hour).padStart(2, '0') + ':00';
    const hourHeading = element('th', label);
    hourHeading.scope = 'col';
    heading.append(hourHeading);
    hourFlags.forEach(([, mask], index) => {
      const cell = flagRows[index].insertCell();
      const status = !record ? 'Thiếu dữ liệu' : record[5] & mask ? 'Có cảnh báo' : 'Không có cảnh báo';
      cell.textContent = !record ? '—' : record[5] & mask ? '●' : '·';
      cell.classList.toggle('flagged', Boolean(record && record[5] & mask));
      cell.setAttribute('aria-label', status);
      cell.title = label + ' · ' + status;
    });
    const row = values.insertRow();
    row.insertCell().textContent = label;
    for (let i = 0; i < 5; i++) row.insertCell().textContent = format(record?.[i]);
    row.insertCell().textContent = record?.[2] == null ? '—' : record[6] ? 'Trạm OpenAQ' : 'Mô hình Open-Meteo';
  }
  flags.append(table);
}

function renderWeather() {
  const selection = weatherSelection();
  weatherSeries = weatherRows(selection);
  $('weather-period').textContent = selection
    ? (selection.byDay ? displayDate(isoDay(selection.start)) + ' – ' : '')
      + displayDate(isoDay(selection.end)) + ' · Giờ Việt Nam (UTC+7)'
    : 'Chọn ngày và điểm đến để xem số liệu.';
  const tbody = $('weather-values').tBodies[0];
  tbody.replaceChildren();
  for (const [label, local] of weatherSeries) {
    const tr = tbody.insertRow();
    for (const value of [label, ...[local[0], local[1]].map(format)]) {
      tr.insertCell().textContent = value;
    }
  }
  drawCharts();
}

function loadHourly(point) {
  if (hourlyRequests.has(point)) return hourlyRequests.get(point);
  const request = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'hourly/' + encodeURIComponent(point) + '.js';
    script.onload = () => {
      script.remove();
      if (hourly[point]) resolve();
      else reject(new Error('Missing hourly payload'));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error('Unable to load hourly payload'));
    };
    document.head.append(script);
  }).finally(() => hourlyRequests.delete(point));
  hourlyRequests.set(point, request);
  return request;
}

async function updateHourly() {
  const selection = weatherSelection();
  const point = selection?.point;
  const status = $('hour-load-status');
  $('hour-retry').hidden = true;
  status.textContent = '';
  renderWeather();
  renderHourly(selection);
  if (!point || !availableHourly.has(point) || hourly[point]) return;
  status.textContent = 'Đang tải dữ liệu theo giờ…';
  try {
    await loadHourly(point);
    if (weatherSelection()?.point !== point) return;
    status.textContent = '';
    renderWeather();
    renderHourly(weatherSelection());
  } catch {
    if (weatherSelection()?.point !== point) return;
    status.textContent = 'Không tải được dữ liệu theo giờ.';
    $('hour-retry').hidden = false;
  }
}

function scopedWeatherPoints() {
  return Object.entries(destinations).filter(([, point]) => inScope(point[1], point[2]));
}

function renderWeatherPoints(preferred = $('weather-point').value) {
  const province = $('weather-province').value;
  const points = scopedWeatherPoints().filter(([, point]) => point[1] === province)
    .sort((a, b) => a[1][0].localeCompare(b[1][0], 'vi'));
  $('weather-point').replaceChildren(...points.map(([id, point]) => new Option(point[0], id)));
  if (points.some(([id]) => id === preferred)) $('weather-point').value = preferred;
  $('weather-point').disabled = !points.length;
  updateHourly();
}

function renderAll() {
  const province = $('weather-province');
  const preferred = province.value || 'Hà Nội';
  const options = [...new Set(scopedWeatherPoints().map(([, point]) => point[1]))]
    .sort((a, b) => a.localeCompare(b, 'vi'));
  province.replaceChildren(...options.map(value => new Option(value === 'Sapa' ? 'Sa Pa' : value, value)));
  if (options.includes(preferred)) province.value = preferred;
  province.disabled = !options.length;
  renderDay();
  renderWeatherPoints();
}

$('catalog-count').textContent = format(Object.keys(destinations).length);
const analyzedCount = $('analyzed-count');
if (analyzedCount) analyzedCount.textContent = format(new Set(daily.map(row => row[1])).size);
$('range').textContent = [dates[0], dates.at(-1)].map(displayDate).join(' – ');
$('date').min = dates[0];
$('date').max = dates.at(-1);
$('date').value = dates.at(-1);
for (const [id, field] of [['province', 1], ['type', 2]]) {
  const values = [...new Set(Object.values(destinations).map(destination => destination[field]))];
  values.sort((a, b) => a.localeCompare(b, 'vi'));
  for (const value of values) $(id).add(new Option(value === 'Sapa' ? 'Sa Pa' : value, value));
}
for (const id of ['date', 'province', 'type']) $(id).addEventListener('change', renderAll);
$('weather-province').addEventListener('change', () => renderWeatherPoints());
for (const id of ['weather-point', 'granularity']) $(id).addEventListener('change', updateHourly);
$('disaster-day').addEventListener('change', renderEvents);
$('hour-retry').addEventListener('click', updateHourly);
$('reset').addEventListener('click', () => {
  $('date').value = dates.at(-1);
  $('province').value = '';
  $('type').value = '';
  $('granularity').value = 'hour';
  $('disaster-day').checked = false;
  $('weather-province').value = '';
  $('weather-point').value = '';
  renderAll();
});
$('detail-weather-link').addEventListener('click', () => {
  $('detail').close();
  $('weather-province').value = destinations[detailPoint][1];
  renderWeatherPoints(String(detailPoint));
  $('weather').scrollIntoView();
  $('weather-point').focus({preventScroll: true});
});
$('download').addEventListener('click', () => {
  const rows = [['Ngày', 'Điểm đến', 'Khu vực', 'Loại hình', 'Hạng', 'Điểm', 'PM2.5', 'Mức rủi ro', 'Lý do', 'Khuyến nghị'],
    ...selected.map(row => [row[0], ...destinations[row[1]].slice(0, 3), row[9], row[2], row[3], row[4], reasons(row), row[6]])];
  const csv = rows.map(row => row.map(value => '"' + String(value ?? '').replaceAll('"', '""') + '"').join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], {type: 'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'du-lich-' + $('date').value + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
});

renderAll();
window.addEventListener('resize', drawCharts);
