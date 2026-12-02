import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/hooks/use-theme';
import { fontFamily, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/lib/api';
import {
  BusRouteDetail,
  CongestionLevel,
  fetchBusRouteById,
  fetchBusRoutes,
  fetchMetroLineById,
  fetchMetroLines,
  fetchTrafficOverview,
  MetroLineDetail,
  simulateTrafficRefresh,
  TrafficOverview,
  TrafficSegmentItem,
} from '@/lib/transport-api';

const OPENFREEMAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

const isExpoGo =
  Constants.appOwnership === 'expo' ||
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

let MapLibreComponents: {
  Map: any;
  Camera: any;
  GeoJSONSource: any;
  Layer: any;
} | null = null;

if (!isExpoGo && Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mapModule = require('@maplibre/maplibre-react-native');
    if (
      mapModule?.Map &&
      mapModule?.Camera &&
      mapModule?.GeoJSONSource &&
      mapModule?.Layer
    ) {
      MapLibreComponents = {
        Map: mapModule.Map,
        Camera: mapModule.Camera,
        GeoJSONSource: mapModule.GeoJSONSource,
        Layer: mapModule.Layer,
      };
    }
  } catch {
    MapLibreComponents = null;
  }
}

type LayerMode = 'ALL' | 'METRO' | 'BRT' | 'TRAFFIC';

const BRT_COLORS: Record<string, string> = {
  'BRT-1': '#7C3AED', // Phase 1 Electric Purple
  'BRT-2': '#A855F7', // Phase 2 Royal Violet
};

const TRAFFIC_COLORS: Record<
  CongestionLevel,
  { fg: string; bg: string; label: string }
> = {
  // Google Maps traffic palette (distinct from Cairo Metro Line 3 dark green #2E7D32)
  HIGH: { fg: '#E53935', bg: '#FEE2E2', label: 'High' },
  MODERATE: { fg: '#FF9800', bg: '#FEF3C7', label: 'Moderate' },
  LOW: { fg: '#18B870', bg: '#DCFCE7', label: 'Low' },
};

/**
 * Smooths a sequence of [lng, lat] points using Catmull-Rom spline interpolation
 * so bus traffic corridors flow organically instead of sharp jagged elbows.
 */
function smoothLineCoords(
  pts: Array<[number, number]>,
  subdivisions = 6
): Array<[number, number]> {
  if (pts.length < 3) return pts;
  const result: Array<[number, number]> = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < subdivisions; s++) {
      const t = s / subdivisions;
      const t2 = t * t;
      const t3 = t2 * t;
      const lng =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const lat =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      result.push([lng, lat]);
    }
  }
  result.push(pts[pts.length - 1]);
  return result;
}

function buildGeoJsonData(
  metroLines: MetroLineDetail[],
  busRoutes: BusRouteDetail[],
  segments: TrafficSegmentItem[],
  selectedMetroLine: number | null,
  selectedBrtCode: string | null
) {
  const metroLineFeatures: any[] = [];
  const metroStationFeatures: any[] = [];
  const seenInterchanges = new Set<string>();

  const filteredMetroLines =
    selectedMetroLine !== null
      ? metroLines.filter((l) => l.number === selectedMetroLine)
      : metroLines;

  for (const line of filteredMetroLines) {
    const trunk = line.stations
      .filter((s) => !s.branch)
      .sort((a, b) => a.order - b.order);
    const branchNames = Array.from(
      new Set(line.stations.map((s) => s.branch).filter(Boolean) as string[])
    );
    const hub = trunk.length > 0 ? trunk[trunk.length - 1] : null;

    if (trunk.length > 1) {
      metroLineFeatures.push({
        type: 'Feature',
        properties: { color: line.color, lineNumber: line.number },
        geometry: {
          type: 'LineString',
          coordinates: trunk.map((s) => [s.lng, s.lat]),
        },
      });
    }
    for (const bName of branchNames) {
      const bStops = line.stations
        .filter((s) => s.branch === bName)
        .sort((a, b) => a.order - b.order);
      if (bStops.length > 0) {
        const coords: Array<[number, number]> = [];
        if (hub) coords.push([hub.lng, hub.lat]);
        bStops.forEach((s) => coords.push([s.lng, s.lat]));
        metroLineFeatures.push({
          type: 'Feature',
          properties: { color: line.color, lineNumber: line.number },
          geometry: { type: 'LineString', coordinates: coords },
        });
      }
    }

    for (const st of line.stations) {
      if (st.isInterchange) {
        if (seenInterchanges.has(st.id)) continue;
        seenInterchanges.add(st.id);
      }
      metroStationFeatures.push({
        type: 'Feature',
        properties: {
          name: st.nameEn,
          lineNumber: line.number,
          isInterchange: st.isInterchange,
          color: st.isInterchange ? '#0F172A' : line.color,
          radius: st.isInterchange ? 5.5 : 3,
        },
        geometry: { type: 'Point', coordinates: [st.lng, st.lat] },
      });
    }
  }

  const busRouteMap = new Map<string, BusRouteDetail>();
  const brtLineFeatures: any[] = [];
  const brtStationFeatures: any[] = [];

  for (const r of busRoutes) {
    busRouteMap.set(r.id, r);
    // Only render active BRT routes (or all if no BRT exists)
    if (!r.code.startsWith('BRT-')) continue;
    if (selectedBrtCode && r.code !== selectedBrtCode) continue;

    const color = BRT_COLORS[r.code] ?? '#7C3AED';
    const sortedStops = [...(r.stops ?? [])].sort((a, b) => a.order - b.order);
    if (sortedStops.length >= 2) {
      const rawCoords: Array<[number, number]> = sortedStops.map((s) => [
        s.lng,
        s.lat,
      ]);
      brtLineFeatures.push({
        type: 'Feature',
        properties: { code: r.code, name: r.nameEn, color },
        geometry: {
          type: 'LineString',
          coordinates: smoothLineCoords(rawCoords, 5),
        },
      });
    }
    for (const st of sortedStops) {
      brtStationFeatures.push({
        type: 'Feature',
        properties: {
          name: st.nameEn,
          routeCode: r.code,
          color,
        },
        geometry: { type: 'Point', coordinates: [st.lng, st.lat] },
      });
    }
  }

  const trafficFeatures: any[] = [];
  const trafficNodeFeatures: any[] = [];
  const byRoute = new Map<string, TrafficSegmentItem[]>();
  for (const seg of segments) {
    const arr = byRoute.get(seg.busRouteId) ?? [];
    arr.push(seg);
    byRoute.set(seg.busRouteId, arr);
  }

  for (const [routeId, routeSegs] of byRoute.entries()) {
    const route = busRouteMap.get(routeId);
    const stops = route?.stops ?? [];
    const mid = Math.max(1, Math.floor(stops.length / 2));

    routeSegs.forEach((seg, idx) => {
      let rawCoords: Array<[number, number]> = [
        [seg.startLng, seg.startLat],
        [seg.endLng, seg.endLat],
      ];
      if (stops.length >= 3) {
        const slice =
          routeSegs.length === 1
            ? stops
            : idx === 0
              ? stops.slice(0, mid + 1)
              : stops.slice(mid);
        if (slice.length >= 2) {
          rawCoords = slice.map((st) => [st.lng, st.lat]);
        }
      }
      const coords = smoothLineCoords(rawCoords, 6);
      const midPt = coords[Math.floor(coords.length / 2)];
      const props = {
        id: seg.id,
        routeCode: seg.busRouteCode,
        name: seg.segmentName,
        level: seg.congestionLevel,
        speed: seg.averageSpeedKmh,
        delay: seg.delayMinutes,
        color: TRAFFIC_COLORS[seg.congestionLevel].fg,
      };
      trafficFeatures.push({
        type: 'Feature',
        properties: props,
        geometry: {
          type: 'LineString',
          coordinates: coords,
        },
      });
      trafficNodeFeatures.push({
        type: 'Feature',
        properties: props,
        geometry: {
          type: 'Point',
          coordinates: midPt,
        },
      });
    });
  }

  return {
    metroLinesGeoJson: { type: 'FeatureCollection', features: metroLineFeatures },
    metroStationsGeoJson: {
      type: 'FeatureCollection',
      features: metroStationFeatures,
    },
    brtLinesGeoJson: { type: 'FeatureCollection', features: brtLineFeatures },
    brtStationsGeoJson: {
      type: 'FeatureCollection',
      features: brtStationFeatures,
    },
    trafficGeoJson: { type: 'FeatureCollection', features: trafficFeatures },
    trafficNodesGeoJson: {
      type: 'FeatureCollection',
      features: trafficNodeFeatures,
    },
  };
}

function computeGeoBounds(
  collections: Array<{ features: Array<{ geometry: any }> }>
): {
  bounds: [[number, number], [number, number]] | null;
  center: [number, number];
  zoom: number;
} {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  const visitCoord = (c: [number, number]) => {
    if (c[0] < minLng) minLng = c[0];
    if (c[0] > maxLng) maxLng = c[0];
    if (c[1] < minLat) minLat = c[1];
    if (c[1] > maxLat) maxLat = c[1];
  };

  for (const fc of collections) {
    for (const f of fc.features) {
      const g = f.geometry;
      if (!g) continue;
      if (g.type === 'Point') {
        visitCoord(g.coordinates);
      } else if (g.type === 'LineString') {
        for (const c of g.coordinates) visitCoord(c);
      }
    }
  }

  if (!Number.isFinite(minLng)) {
    return { bounds: null, center: [31.2357, 30.0444], zoom: 11.4 };
  }

  const centerLng = (minLng + maxLng) / 2;
  const centerLat = (minLat + maxLat) / 2;
  const maxSpan = Math.max(maxLng - minLng, maxLat - minLat);
  const zoom =
    maxSpan > 0.28 ? 10.2 : maxSpan > 0.18 ? 10.9 : maxSpan > 0.1 ? 11.6 : 12.4;

  return {
    bounds: [
      [minLng, minLat],
      [maxLng, maxLat],
    ],
    center: [centerLng, centerLat],
    zoom,
  };
}

function buildMapLibreWebViewHtml(
  metroLinesGeoJson: any,
  metroStationsGeoJson: any,
  brtLinesGeoJson: any,
  brtStationsGeoJson: any,
  trafficGeoJson: any,
  trafficNodesGeoJson: any,
  showMetro: boolean,
  showBrt: boolean,
  showTraffic: boolean,
  fitBounds: [[number, number], [number, number]] | null
): string {
  const payload = JSON.stringify({
    metroLinesGeoJson,
    metroStationsGeoJson,
    brtLinesGeoJson,
    brtStationsGeoJson,
    trafficGeoJson,
    trafficNodesGeoJson,
    showMetro,
    showBrt,
    showTraffic,
    isCombined: (showMetro || showBrt) && showTraffic,
    fitBounds,
  });

  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" rel="stylesheet" />
  <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #E2E8F0; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
    .maplibregl-ctrl-attrib { display: none !important; }
    .maplibregl-ctrl-top-right { top: 86px !important; right: 12px !important; }
    .maplibregl-ctrl-group { border-radius: 12px !important; overflow: hidden; box-shadow: 0 4px 14px rgba(15,23,42,0.12) !important; border: 1px solid #E2E8F0 !important; }
    .maplibregl-popup-content { border-radius: 14px; padding: 10px 14px; font-size: 13px; color: #0F172A; box-shadow: 0 8px 24px rgba(15,23,42,0.18); }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    const data = ${payload};
    const map = new maplibregl.Map({
      container: 'map',
      style: '${OPENFREEMAP_STYLE}',
      center: [31.2357, 30.0444],
      zoom: 11.8,
      attributionControl: false
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    // Force clean English/Latin labels on every symbol layer so Arabic never renders disconnected/reversed
    map.on('style.load', () => {
      const style = map.getStyle();
      if (style && Array.isArray(style.layers)) {
        style.layers.forEach((layer) => {
          if (layer.type === 'symbol' && layer.layout && layer.layout['text-field']) {
            try {
              map.setLayoutProperty(layer.id, 'text-field', [
                'coalesce',
                ['get', 'name:en'],
                ['get', 'name:latin'],
                ['get', 'name_en'],
                ''
              ]);
            } catch (e) {}
          }
        });
      }
    });

    map.on('load', () => {
      if (data.showTraffic) {
        map.addSource('traffic', { type: 'geojson', data: data.trafficGeoJson });
        map.addSource('traffic-nodes', { type: 'geojson', data: data.trafficNodesGeoJson });
        // When both BRT & Traffic are visible ('All' view), render Traffic as a wider
        // glowing band underneath the thin purple BRT centerline so both remain 100% visible!
        const brtOverlap = data.showBrt && data.showTraffic;
        map.addLayer({
          id: 'traffic-glow',
          type: 'line',
          source: 'traffic',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': brtOverlap ? 14 : 11,
            'line-opacity': brtOverlap ? 0.28 : 0.22,
            'line-blur': 4
          }
        });
        map.addLayer({
          id: 'traffic-lines',
          type: 'line',
          source: 'traffic',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': brtOverlap ? 8.5 : 4.2,
            'line-opacity': brtOverlap ? 0.72 : 0.9
          }
        });
        map.addLayer({
          id: 'traffic-nodes-layer',
          type: 'circle',
          source: 'traffic-nodes',
          paint: {
            'circle-radius': 4.8,
            'circle-color': ['get', 'color'],
            'circle-stroke-color': '#FFFFFF',
            'circle-stroke-width': 2
          }
        });
        // Calm opacity-breathing traffic line pulse (exact Makan StatusDot rhythm: 900ms each way)
        const pulseStart = performance.now();
        function animateTrafficPulse(now) {
          const elapsed = (now - pulseStart) % 1800;
          const phase = elapsed < 900 ? elapsed / 900 : (1800 - elapsed) / 900;
          const eased = phase * phase * (3 - 2 * phase);
          const lineOpacity = (data.isCombined ? 0.3 : 0.35) + eased * (data.isCombined ? 0.48 : 0.6);
          const glowOpacity = 0.08 + eased * 0.16;
          try {
            map.setPaintProperty('traffic-lines', 'line-opacity', lineOpacity);
            map.setPaintProperty('traffic-glow', 'line-opacity', glowOpacity);
          } catch (e) {}
          requestAnimationFrame(animateTrafficPulse);
        }
        requestAnimationFrame(animateTrafficPulse);
      }

      if (data.showMetro) {
        map.addSource('metro-lines', { type: 'geojson', data: data.metroLinesGeoJson });
        map.addLayer({
          id: 'metro-casing',
          type: 'line',
          source: 'metro-lines',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#FFFFFF', 'line-width': 5.2, 'line-opacity': 0.9 }
        });
        map.addLayer({
          id: 'metro-lines-layer',
          type: 'line',
          source: 'metro-lines',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': 3.2,
            'line-opacity': 0.96
          }
        });

        map.addSource('metro-stations', { type: 'geojson', data: data.metroStationsGeoJson });
        map.addLayer({
          id: 'metro-stations-regular',
          type: 'circle',
          source: 'metro-stations',
          filter: ['==', ['get', 'isInterchange'], false],
          paint: {
            'circle-radius': 3.2,
            'circle-color': '#FFFFFF',
            'circle-stroke-color': ['get', 'color'],
            'circle-stroke-width': 2
          }
        });
        map.addLayer({
          id: 'metro-stations-interchange',
          type: 'circle',
          source: 'metro-stations',
          filter: ['==', ['get', 'isInterchange'], true],
          paint: {
            'circle-radius': 5.8,
            'circle-color': '#FFFFFF',
            'circle-stroke-color': '#0F172A',
            'circle-stroke-width': 2.5
          }
        });
      }

      if (data.showBrt) {
        const brtOverlap = data.showBrt && data.showTraffic;
        map.addSource('brt-lines', { type: 'geojson', data: data.brtLinesGeoJson });
        if (!brtOverlap) {
          map.addLayer({
            id: 'brt-casing',
            type: 'line',
            source: 'brt-lines',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#FFFFFF', 'line-width': 6, 'line-opacity': 0.92 }
          });
        }
        map.addLayer({
          id: 'brt-lines-layer',
          type: 'line',
          source: 'brt-lines',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': brtOverlap ? 2.2 : 3.6,
            'line-opacity': 0.96
          }
        });

        map.addSource('brt-stations', { type: 'geojson', data: data.brtStationsGeoJson });
        map.addLayer({
          id: 'brt-stations-layer',
          type: 'circle',
          source: 'brt-stations',
          paint: {
            'circle-radius': 3.5,
            'circle-color': '#FFFFFF',
            'circle-stroke-color': ['get', 'color'],
            'circle-stroke-width': 2.2
          }
        });
      }

      // Single prioritized click handler so tapping a Metro or BRT station NEVER
      // opens an overlapping road traffic popup underneath it.
      let activePopup = null;
      const showSinglePopup = (lngLat, html) => {
        if (activePopup) {
          activePopup.remove();
          activePopup = null;
        }
        activePopup = new maplibregl.Popup({ closeButton: false })
          .setLngLat(lngLat)
          .setHTML(html)
          .addTo(map);
      };

      map.on('click', (e) => {
        const metroLayers = data.showMetro
          ? ['metro-stations-interchange', 'metro-stations-regular'].filter((id) => map.getLayer(id))
          : [];
        if (metroLayers.length > 0) {
          const hits = map.queryRenderedFeatures(e.point, { layers: metroLayers });
          if (hits.length > 0) {
            const p = hits[0].properties;
            showSinglePopup(
              e.lngLat,
              '<b>' + p.name + '</b><br/>' + (p.isInterchange ? 'Interchange Station' : 'Metro Line ' + p.lineNumber)
            );
            return;
          }
        }

        if (data.showBrt && map.getLayer('brt-stations-layer')) {
          const brtHits = map.queryRenderedFeatures(e.point, { layers: ['brt-stations-layer'] });
          if (brtHits.length > 0) {
            const p = brtHits[0].properties;
            showSinglePopup(e.lngLat, '<b>' + p.name + '</b><br/>Egyptian Ring Road ' + p.routeCode);
            return;
          }
        }

        const trafficLayers = data.showTraffic
          ? ['traffic-nodes-layer', 'traffic-lines'].filter((id) => map.getLayer(id))
          : [];
        if (trafficLayers.length > 0) {
          const tHits = map.queryRenderedFeatures(e.point, { layers: trafficLayers });
          if (tHits.length > 0) {
            const p = tHits[0].properties;
            showSinglePopup(
              e.lngLat,
              '<b>' + p.routeCode + ' · ' + p.level + '</b><br/>' + p.name + '<br/>' + p.speed + ' km/h · +' + p.delay + ' min'
            );
            return;
          }
        }

        if (activePopup) {
          activePopup.remove();
          activePopup = null;
        }
      });

      // Automatically fit camera to the active filtered layer/line
      if (data.fitBounds) {
        map.fitBounds(data.fitBounds, {
          padding: { top: 120, bottom: 165, left: 32, right: 32 },
          duration: 550,
          maxZoom: 13.2
        });
      }
    });

    window.flyToPoint = function(lng, lat, zoom) {
      map.flyTo({ center: [lng, lat], zoom: zoom || 13, duration: 750 });
    };
  </script>
</body>
</html>`;
}

export default function InteractiveMapScreen() {
  const theme = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ layer?: string }>();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { token, logout } = useAuth();
  const webViewRef = useRef<any>(null);

  const initialLayer: LayerMode = (() => {
    const raw = (Array.isArray(params.layer) ? params.layer[0] : params.layer)?.toUpperCase();
    if (raw === 'ALL' || raw === 'METRO' || raw === 'BRT' || raw === 'TRAFFIC') {
      return raw;
    }
    return 'METRO';
  })();

  // Default to clean Metro view (or pre-selected layer when opened via ?layer=TRAFFIC etc.)
  const [layerMode, setLayerMode] = useState<LayerMode>(initialLayer);
  const [selectedMetroLine, setSelectedMetroLine] = useState<number | null>(null);
  const [selectedBrtCode, setSelectedBrtCode] = useState<string | null>(null);
  const [sheetExpanded, setSheetExpanded] = useState(false);

  // Interactive 60fps spring-animated bottom sheet geometry
  const expandedHeight = Math.round(windowHeight * 0.56);
  const collapsedHeight = 112 + Math.max(insets.bottom, 14);
  const collapsedY = Math.max(0, expandedHeight - collapsedHeight);

  const sheetTranslateY = useRef(new Animated.Value(collapsedY)).current;
  const sheetStartY = useRef(collapsedY);
  const expandedRef = useRef(false);

  const animateSheet = useCallback(
    (expand: boolean) => {
      expandedRef.current = expand;
      setSheetExpanded(expand);
      const target = expand ? 0 : collapsedY;
      sheetStartY.current = target;
      Animated.spring(sheetTranslateY, {
        toValue: target,
        tension: 72,
        friction: 12,
        useNativeDriver: true,
      }).start();
    },
    [collapsedY, sheetTranslateY]
  );

  // Keep collapsed position synced if window height changes
  useEffect(() => {
    if (!expandedRef.current) {
      sheetTranslateY.setValue(collapsedY);
      sheetStartY.current = collapsedY;
    }
  }, [collapsedY, sheetTranslateY]);

  const sheetPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_evt, gesture) => Math.abs(gesture.dy) > 6,
        onPanResponderGrant: () => {
          sheetStartY.current = expandedRef.current ? 0 : collapsedY;
        },
        onPanResponderMove: (_evt, gesture) => {
          const raw = sheetStartY.current + gesture.dy;
          // Smooth clamped drag with subtle rubber-band feel at top/bottom bounds
          const clamped = Math.max(-12, Math.min(collapsedY + 12, raw));
          sheetTranslateY.setValue(clamped);
        },
        onPanResponderRelease: (_evt, gesture) => {
          const projected = sheetStartY.current + gesture.dy;
          const shouldExpand =
            gesture.vy < -0.35 ||
            (gesture.vy <= 0.35 && projected < collapsedY * 0.55);
          animateSheet(shouldExpand);
        },
      }),
    [collapsedY, sheetTranslateY, animateSheet]
  );
  const [metroLines, setMetroLines] = useState<MetroLineDetail[]>([]);
  const [busRoutes, setBusRoutes] = useState<BusRouteDetail[]>([]);
  const [traffic, setTraffic] = useState<TrafficOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [cameraCenter, setCameraCenter] = useState<[number, number]>([
    31.2357, 30.0444,
  ]);
  const [cameraZoom, setCameraZoom] = useState(11.4);

  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => setMapReady(true), 180);
      return () => {
        clearTimeout(timer);
        setMapReady(false);
      };
    }, [])
  );

  const loadAll = useCallback(async () => {
    if (!token) return;
    try {
      const [linesSummary, busSummary, trafficData] = await Promise.all([
        metroLines.length > 0 ? Promise.resolve(null) : fetchMetroLines(token),
        busRoutes.length > 0 ? Promise.resolve(null) : fetchBusRoutes(token),
        fetchTrafficOverview(token),
      ]);

      if (linesSummary) {
        const details = await Promise.all(
          linesSummary.map((l) => fetchMetroLineById(l.id, token))
        );
        setMetroLines(details);
      }

      if (busSummary) {
        const busDetails = await Promise.all(
          busSummary.map((b) => fetchBusRouteById(b.id, token))
        );
        setBusRoutes(busDetails);
      }

      setTraffic(trafficData);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
      }
    } finally {
      setLoading(false);
    }
  }, [token, metroLines.length, busRoutes.length, logout]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRefreshTraffic = async () => {
    if (!token || simulating) return;
    setSimulating(true);
    try {
      const updated = await simulateTrafficRefresh(token);
      setTraffic(updated);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout();
      }
    } finally {
      setSimulating(false);
    }
  };

  const focusCorridor = (seg: TrafficSegmentItem) => {
    const midLng = (seg.startLng + seg.endLng) / 2;
    const midLat = (seg.startLat + seg.endLat) / 2;
    animateSheet(false);
    if (layerMode === 'METRO') {
      setLayerMode('TRAFFIC');
    }
    setCameraCenter([midLng, midLat]);
    setCameraZoom(12.8);
    webViewRef.current?.injectJavaScript(
      `window.flyToPoint && window.flyToPoint(${midLng}, ${midLat}, 12.8); true;`
    );
  };

  const {
    metroLinesGeoJson,
    metroStationsGeoJson,
    brtLinesGeoJson,
    brtStationsGeoJson,
    trafficGeoJson,
    trafficNodesGeoJson,
  } = useMemo(
    () =>
      buildGeoJsonData(
        metroLines,
        busRoutes,
        traffic?.segments ?? [],
        layerMode === 'METRO' ? selectedMetroLine : null,
        layerMode === 'BRT' ? selectedBrtCode : null
      ),
    [
      metroLines,
      busRoutes,
      traffic?.segments,
      layerMode,
      selectedMetroLine,
      selectedBrtCode,
    ]
  );

  const showMetro = layerMode === 'ALL' || layerMode === 'METRO';
  const showBrt = layerMode === 'ALL' || layerMode === 'BRT';
  const showTraffic = layerMode === 'ALL' || layerMode === 'TRAFFIC';

  const activeFocus = useMemo(() => {
    const activeCollections: Array<{ features: Array<{ geometry: any }> }> = [];
    if (showMetro) activeCollections.push(metroLinesGeoJson);
    if (showBrt) activeCollections.push(brtLinesGeoJson);
    if (showTraffic) activeCollections.push(trafficGeoJson);
    return computeGeoBounds(activeCollections);
  }, [showMetro, showBrt, showTraffic, metroLinesGeoJson, brtLinesGeoJson, trafficGeoJson]);

  // Keep native MapLibre camera centered on the active filtered layer/line
  useEffect(() => {
    setCameraCenter(activeFocus.center);
    setCameraZoom(activeFocus.zoom);
  }, [activeFocus]);

  const mapHtml = useMemo(
    () =>
      buildMapLibreWebViewHtml(
        metroLinesGeoJson,
        metroStationsGeoJson,
        brtLinesGeoJson,
        brtStationsGeoJson,
        trafficGeoJson,
        trafficNodesGeoJson,
        showMetro,
        showBrt,
        showTraffic,
        activeFocus.bounds
      ),
    [
      metroLinesGeoJson,
      metroStationsGeoJson,
      brtLinesGeoJson,
      brtStationsGeoJson,
      trafficGeoJson,
      trafficNodesGeoJson,
      showMetro,
      showBrt,
      showTraffic,
      activeFocus.bounds,
    ]
  );

  return (
    <View style={styles.root}>
      {/* Full-Screen Interactive Vector Map */}
      {loading ? (
        <View style={[styles.fullCenter, { backgroundColor: theme.background }]}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading Cairo Transit Map...
          </Text>
        </View>
      ) : MapLibreComponents ? (
        mapReady ? (
          <MapLibreComponents.Map
            style={styles.fullMap}
            mapStyle={OPENFREEMAP_STYLE}
            logoEnabled={false}
            attributionEnabled={false}
          >
            <MapLibreComponents.Camera
              centerCoordinate={cameraCenter}
              zoomLevel={cameraZoom}
              animationDuration={600}
            />
            {showTraffic ? (
              <>
                <MapLibreComponents.GeoJSONSource
                  id="traffic-corridors-src"
                  data={trafficGeoJson}
                >
                  <MapLibreComponents.Layer
                    id="traffic-glow-layer"
                    type="line"
                    style={{
                      lineColor: ['get', 'color'],
                      lineWidth: 11,
                      lineOpacity: 0.22,
                      lineBlur: 4,
                      lineCap: 'round',
                      lineJoin: 'round',
                    }}
                  />
                  <MapLibreComponents.Layer
                    id="traffic-corridors-layer"
                    type="line"
                    style={{
                      lineColor: ['get', 'color'],
                      lineWidth: 3.6,
                      lineOpacity: 0.9,
                      lineCap: 'round',
                      lineJoin: 'round',
                    }}
                  />
                </MapLibreComponents.GeoJSONSource>
                <MapLibreComponents.GeoJSONSource
                  id="traffic-nodes-src"
                  data={trafficNodesGeoJson}
                >
                  <MapLibreComponents.Layer
                    id="traffic-nodes-layer"
                    type="circle"
                    style={{
                      circleRadius: 5.5,
                      circleColor: ['get', 'color'],
                      circleStrokeColor: '#FFFFFF',
                      circleStrokeWidth: 2,
                    }}
                  />
                </MapLibreComponents.GeoJSONSource>
              </>
            ) : null}
            {showMetro ? (
              <>
                <MapLibreComponents.GeoJSONSource
                  id="metro-lines-src"
                  data={metroLinesGeoJson}
                >
                  <MapLibreComponents.Layer
                    id="metro-casing-layer"
                    type="line"
                    style={{
                      lineColor: '#FFFFFF',
                      lineWidth: 6,
                      lineOpacity: 0.9,
                      lineCap: 'round',
                      lineJoin: 'round',
                    }}
                  />
                  <MapLibreComponents.Layer
                    id="metro-lines-layer"
                    type="line"
                    style={{
                      lineColor: ['get', 'color'],
                      lineWidth: 3.6,
                      lineOpacity: 0.96,
                      lineCap: 'round',
                      lineJoin: 'round',
                    }}
                  />
                </MapLibreComponents.GeoJSONSource>
                <MapLibreComponents.GeoJSONSource
                  id="metro-stations-src"
                  data={metroStationsGeoJson}
                >
                  <MapLibreComponents.Layer
                    id="metro-stations-layer"
                    type="circle"
                    style={{
                      circleRadius: ['get', 'radius'],
                      circleColor: '#FFFFFF',
                      circleStrokeColor: ['get', 'color'],
                      circleStrokeWidth: 2,
                    }}
                  />
                </MapLibreComponents.GeoJSONSource>
              </>
            ) : null}
            {showBrt ? (
              <>
                <MapLibreComponents.GeoJSONSource
                  id="brt-lines-src"
                  data={brtLinesGeoJson}
                >
                  <MapLibreComponents.Layer
                    id="brt-casing-layer"
                    type="line"
                    style={{
                      lineColor: '#FFFFFF',
                      lineWidth: 6,
                      lineOpacity: 0.92,
                      lineCap: 'round',
                      lineJoin: 'round',
                    }}
                  />
                  <MapLibreComponents.Layer
                    id="brt-lines-layer"
                    type="line"
                    style={{
                      lineColor: ['get', 'color'],
                      lineWidth: 3.6,
                      lineOpacity: 0.96,
                      lineCap: 'round',
                      lineJoin: 'round',
                    }}
                  />
                </MapLibreComponents.GeoJSONSource>
                <MapLibreComponents.GeoJSONSource
                  id="brt-stations-src"
                  data={brtStationsGeoJson}
                >
                  <MapLibreComponents.Layer
                    id="brt-stations-layer"
                    type="circle"
                    style={{
                      circleRadius: 3.5,
                      circleColor: '#FFFFFF',
                      circleStrokeColor: ['get', 'color'],
                      circleStrokeWidth: 2.2,
                    }}
                  />
                </MapLibreComponents.GeoJSONSource>
              </>
            ) : null}
          </MapLibreComponents.Map>
        ) : (
          <View style={[styles.fullCenter, { backgroundColor: theme.background }]}>
            <ActivityIndicator size="large" color={theme.primary} />
          </View>
        )
      ) : Platform.OS === 'web' ? (
        <View style={[styles.fullCenter, { backgroundColor: theme.background }]}>
          <Ionicons name="map-outline" size={38} color={theme.primary} />
          <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
            Interactive vector map renders on Android & iOS.
          </Text>
        </View>
      ) : (
        <WebView
          ref={webViewRef}
          originWhitelist={['*']}
          source={{ html: mapHtml }}
          style={styles.fullMap}
          javaScriptEnabled
          domStorageEnabled
        />
      )}

      {/* Floating Top Bar: Back Button + Layer Switcher */}
      <View
        pointerEvents="box-none"
        style={[styles.topOverlay, { top: Math.max(insets.top, 16) + 8 }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backCircle,
            pressed && { opacity: 0.8 },
          ]}
        >
          <Ionicons name="arrow-back" size={20} color="#0F172A" />
        </Pressable>

        <View style={styles.layerPillGroup}>
          {(
            [
              { key: 'ALL', label: 'All' },
              { key: 'METRO', label: 'Metro' },
              { key: 'BRT', label: 'BRT' },
              { key: 'TRAFFIC', label: 'Traffic' },
            ] as const
          ).map((tab) => {
            const active = layerMode === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="button"
                onPress={() => setLayerMode(tab.key)}
                style={[
                  styles.layerPillBtn,
                  active && { backgroundColor: theme.primary },
                ]}
              >
                <Text
                  style={[
                    styles.layerPillText,
                    { color: active ? '#FFFFFF' : '#334155' },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh live traffic"
          disabled={simulating}
          onPress={() => void handleRefreshTraffic()}
          style={({ pressed }) => [
            styles.backCircle,
            pressed && { opacity: 0.8 },
          ]}
        >
          {simulating ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <Ionicons name="refresh" size={19} color={theme.primary} />
          )}
        </Pressable>
      </View>

      {/* Floating Metro Line Sub-Filter (appears when Metro layer is selected) */}
      {layerMode === 'METRO' ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.metroFilterOverlay,
            { top: Math.max(insets.top, 16) + 58 },
          ]}
        >
          <View style={styles.metroFilterPillRow}>
            {(
              [
                { num: null, label: 'All Lines', color: theme.primary },
                { num: 1, label: 'Line 1', color: '#1565C0' },
                { num: 2, label: 'Line 2', color: '#D32F2F' },
                { num: 3, label: 'Line 3', color: '#2E7D32' },
              ] as const
            ).map((opt) => {
              const active = selectedMetroLine === opt.num;
              return (
                <Pressable
                  key={String(opt.num)}
                  accessibilityRole="button"
                  onPress={() => setSelectedMetroLine(opt.num)}
                  style={[
                    styles.metroFilterChip,
                    active && { backgroundColor: opt.color, borderColor: opt.color },
                  ]}
                >
                  {opt.num !== null ? (
                    <View
                      style={[
                        styles.metroFilterDot,
                        { backgroundColor: active ? '#FFFFFF' : opt.color },
                      ]}
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.metroFilterText,
                      { color: active ? '#FFFFFF' : '#334155' },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Floating BRT Phase Sub-Filter (appears when BRT layer is selected) */}
      {layerMode === 'BRT' ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.metroFilterOverlay,
            { top: Math.max(insets.top, 16) + 58 },
          ]}
        >
          <View style={styles.metroFilterPillRow}>
            {(
              [
                { code: null, label: 'All BRT', color: '#7C3AED' },
                { code: 'BRT-1', label: 'Phase 1', color: '#7C3AED' },
                { code: 'BRT-2', label: 'Phase 2', color: '#A855F7' },
              ] as const
            ).map((opt) => {
              const active = selectedBrtCode === opt.code;
              return (
                <Pressable
                  key={String(opt.code)}
                  accessibilityRole="button"
                  onPress={() => setSelectedBrtCode(opt.code)}
                  style={[
                    styles.metroFilterChip,
                    active && {
                      backgroundColor: opt.color,
                      borderColor: opt.color,
                    },
                  ]}
                >
                  {opt.code !== null ? (
                    <View
                      style={[
                        styles.metroFilterDot,
                        { backgroundColor: active ? '#FFFFFF' : opt.color },
                      ]}
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.metroFilterText,
                      { color: active ? '#FFFFFF' : '#334155' },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Bottom Interactive Traffic Sheet (60fps finger-tracking swipe + spring animation) */}
      {traffic ? (
        <Animated.View
          style={[
            styles.bottomSheet,
            {
              height: expandedHeight,
              paddingBottom: Math.max(insets.bottom, 14),
              transform: [{ translateY: sheetTranslateY }],
            },
          ]}
        >
          {/* Sheet Drag Handle + Header (live finger drag + tap toggle) */}
          <View {...sheetPanResponder.panHandlers}>
            <Pressable
              accessibilityRole="button"
              onPress={() => animateSheet(!sheetExpanded)}
              style={styles.sheetHeaderArea}
            >
            <View style={styles.handlePill} />

            <View style={styles.sheetTitleRow}>
              <View style={styles.sheetTitleCol}>
                <View style={styles.liveRow}>
                  <View style={styles.liveDot} />
                  <Text style={[styles.liveEyebrow, { color: theme.primary }]}>
                    LIVE CAIRO TRAFFIC
                  </Text>
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.periodTitle, { color: theme.textPrimary }]}
                >
                  {traffic.context.periodLabel}
                </Text>
              </View>

              <View style={styles.expandChip}>
                <Text style={styles.expandChipText}>
                  {sheetExpanded ? 'Hide' : `${traffic.segments.length} routes`}
                </Text>
                <Ionicons
                  name={sheetExpanded ? 'chevron-down' : 'chevron-up'}
                  size={15}
                  color="#334155"
                />
              </View>
            </View>

            {/* Compact Legend & Status Dots */}
            <View style={styles.miniSummaryRow}>
              <View style={styles.miniSummaryGroup}>
                <View style={styles.miniDotItem}>
                  <View style={[styles.dot, { backgroundColor: '#DC2626' }]} />
                  <Text style={styles.miniCount}>{traffic.summary.high} High</Text>
                </View>
                <View style={styles.miniDotItem}>
                  <View style={[styles.dot, { backgroundColor: '#D97706' }]} />
                  <Text style={styles.miniCount}>
                    {traffic.summary.moderate} Mod
                  </Text>
                </View>
                <View style={styles.miniDotItem}>
                  <View style={[styles.dot, { backgroundColor: '#16A34A' }]} />
                  <Text style={styles.miniCount}>{traffic.summary.low} Low</Text>
                </View>
              </View>

              <View style={styles.metroMiniLegend}>
                <View style={[styles.metroLineDot, { backgroundColor: '#1565C0' }]} />
                <View style={[styles.metroLineDot, { backgroundColor: '#D32F2F' }]} />
                <View style={[styles.metroLineDot, { backgroundColor: '#2E7D32' }]} />
                <Text style={styles.metroLegendLbl}>M1·2·3</Text>
              </View>
            </View>
          </Pressable>
          </View>

          {/* Expandable Corridor List (always mounted inside Animated sheet so swipe reveals it live!) */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.corridorList}
          >
            {traffic.segments.map((seg) => {
              const c = TRAFFIC_COLORS[seg.congestionLevel];
              return (
                <Pressable
                  key={seg.id}
                  accessibilityRole="button"
                  onPress={() => focusCorridor(seg)}
                  style={({ pressed }) => [
                    styles.corridorRow,
                    pressed && { backgroundColor: '#F1F5F9' },
                  ]}
                >
                  <View
                    style={[
                      styles.corridorColorBar,
                      { backgroundColor: c.fg },
                    ]}
                  />
                  <View style={styles.corridorTextCol}>
                    <View style={styles.corridorTopLine}>
                      <Text
                        style={[
                          styles.corridorCode,
                          { color: theme.primary },
                        ]}
                      >
                        {seg.busRouteCode}
                      </Text>
                      <Text style={styles.corridorStats}>
                        {seg.averageSpeedKmh} km/h · +{seg.delayMinutes} min
                      </Text>
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.corridorName,
                        { color: theme.textPrimary },
                      ]}
                    >
                      {seg.segmentName}
                    </Text>
                  </View>
                  <View style={[styles.levelPill, { backgroundColor: c.bg }]}>
                    <Text style={[styles.levelPillText, { color: c.fg }]}>
                      {c.label}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#E2E8F0',
  },
  fullMap: {
    flex: 1,
  },
  fullCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },
  loadingText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
  },
  topOverlay: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  backCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 5,
  },
  layerPillGroup: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    padding: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 5,
  },
  layerPillBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  layerPillText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
    fontWeight: '600',
  },
  metroFilterOverlay: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
  },
  metroFilterPillRow: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    padding: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  metroFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  metroFilterDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  metroFilterText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 11.5,
    fontWeight: '600',
  },
  bottomSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 16,
  },
  sheetHeaderArea: {
    gap: 10,
    paddingBottom: 6,
  },
  handlePill: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sheetTitleCol: {
    flex: 1,
    gap: 2,
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#16A34A',
  },
  liveEyebrow: {
    fontFamily: fontFamily.bold,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  periodTitle: {
    fontFamily: fontFamily.bold,
    fontSize: 15,
    fontWeight: '700',
  },
  expandChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  expandChipText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  miniSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  miniSummaryGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  miniDotItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  miniCount: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
    color: '#334155',
  },
  metroMiniLegend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metroLineDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  metroLegendLbl: {
    fontFamily: fontFamily.semiBold,
    fontSize: 11,
    color: '#64748B',
    marginStart: 2,
  },
  corridorList: {
    paddingTop: 10,
    paddingBottom: spacing.sm,
    gap: 8,
  },
  corridorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  corridorColorBar: {
    width: 4,
    height: 32,
    borderRadius: 2,
  },
  corridorTextCol: {
    flex: 1,
    gap: 2,
  },
  corridorTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  corridorCode: {
    fontFamily: fontFamily.bold,
    fontSize: 11.5,
    fontWeight: '700',
  },
  corridorStats: {
    fontFamily: fontFamily.regular,
    fontSize: 11.5,
    color: '#64748B',
  },
  corridorName: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13.5,
    fontWeight: '600',
  },
  levelPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  levelPillText: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    fontWeight: '700',
  },
});
