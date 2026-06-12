import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, MapPin, Star, Compass, User,
  ArrowRight, ChevronLeft, Navigation,
  Wind, Sun, Droplets, Heart, Map as MapIcon, Settings,
  Mail, Lock, Phone, Globe, CalendarDays, Users, ChevronDown, Eye, EyeOff, Loader2,
  QrCode, Trash2, Check, ShoppingBag, SlidersHorizontal, Leaf, Sparkles, Waves, Landmark
} from 'lucide-react';
import clsx from 'clsx';
import { supabase } from './supabaseClient';
import { calculateLevel, checkAndRewardLevelUp } from './utils/gamification';
import { getBalance, setBalance, addCoins, deductCoins } from './utils/coins';
import { ACHIEVEMENTS_MAP } from './utils/achievements';
import { parseGpsCoordinates, haversineDistance } from './utils/haversine';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const EXPLORE_CATEGORIES = [
  { id: 'Все', icon: Compass, label: 'Все' },
  { id: 'Природа', icon: Leaf, label: 'Природа' },
  { id: 'Мистика', icon: Sparkles, label: 'Мистика' },
  { id: 'Море', icon: Waves, label: 'Море' },
  { id: 'Святыни', icon: Landmark, label: 'Святыни' },
];

const FALLBACK_PLACES = [
  {
    id: 'bozjyra',
    name: 'Урочище Бозжыра',
    location: 'Мангистауская область, Устюрт',
    category: 'Природа',
    rating: 5.0,
    reviews: '2.4k',
    distance: '300 км',
    image: '/bozzhyra.png',
    description: 'Визитная карточка Мангистау. Гигантские известняковые пики и белоснежные каньоны, некогда бывшие дном древнего океана Тетис. Место невероятной силы и марсианских пейзажей.',
    temp: '+32°C',
    wind: '12 м/с'
  },
  {
    id: 'torysh',
    name: 'Долина шаров Торыш',
    location: 'Каратау, Мангистау',
    category: 'Мистика',
    rating: 4.8,
    reviews: '1.2k',
    distance: '110 км',
    image: '/torysh.png',
    description: 'Бескрайнее поле, усыпанное гигантскими конкрециями идеально круглой формы. Загадка происхождения этих каменных шаров до сих пор не разгадана учеными.',
    temp: '+28°C',
    wind: '8 м/с'
  },
  {
    id: 'caspian',
    name: 'Скальная Тропа',
    location: 'Актау, Побережье',
    category: 'Море',
    rating: 4.9,
    reviews: '3.8k',
    distance: '0 км',
    image: '/caspian.png',
    description: 'Уникальный пешеходный маршрут по скалистому берегу Каспийского моря. Вечером здесь зажигается потрясающая подсветка, а волны бьются о древние камни.',
    temp: '+25°C',
    wind: '15 м/с'
  }
];

const MAP_POINTS = [
  { id: 'bozjyra', name: 'Урочище Бозжыра', x: 75, y: 35, image: '/bozzhyra.png', rating: 5.0 },
  { id: 'torysh', name: 'Долина шаров Торыш', x: 35, y: 25, image: '/torysh.png', rating: 4.8 },
  { id: 'caspian', name: 'Скальная Тропа', x: 20, y: 65, image: '/caspian.png', rating: 4.9 },
  { id: 'beket', name: 'Бекет-Ата', x: 85, y: 75, image: '/bozzhyra.png', rating: 5.0 },
  { id: 'sherkala', name: 'Шеркала', x: 50, y: 45, image: '/torysh.png', rating: 4.7 }
];

const ROUTES = [
  { id: 'mars', title: 'Марсианские пейзажи', desc: 'Торыш → Шеркала → Бозжыра', points: ['torysh', 'sherkala', 'bozjyra'], color: 'var(--accent)', time: '2 дня' },
  { id: 'spirit', title: 'Духовный Мангистау', desc: 'Актау → Шеркала → Бекет-Ата', points: ['caspian', 'sherkala', 'beket'], color: '#10B981', time: '3 дня' }
];

const CITIES = [
  { name: 'Актау', x: 22, y: 70 },
  { name: 'Жанаозен', x: 55, y: 85 },
  { name: 'Форт-Шевченко', x: 10, y: 35 },
  { name: 'Шетпе', x: 45, y: 55 }
];

const ROUTE_POINT_TO_DB_ID = {
  'torysh': 2,
  'sherkala': 5,
  'bozjyra': 6,
  'caspian': 4,
  'beket': 1
};

const SHOP_ITEMS = [
  { id: 1, name: 'Скидка 15% на джип-тур в Бозжыра', price: 500, category: 'Туры', desc: 'Скидка на однодневный джип-тур с опытным гидом', icon: '🚙' },
  { id: 2, name: 'Аренда спального мешка на 3 дня', price: 200, category: 'Снаряжение', desc: 'Утепленный спальный мешок для ночевки под звездами', icon: '🎒' },
  { id: 3, name: 'Фирменный термос «Мангистау»', price: 800, category: 'Мерч', desc: 'Металлический термос (1л) с гравировкой каньона Бозжыра', icon: '☕' },
  { id: 4, name: 'Бесплатный билет в Краеведческий музей', price: 150, category: 'Культура', desc: 'Входной билет в музей истории Мангистау в Актау', icon: '🏛️' },
  { id: 5, name: 'Скидка 10% в этно-ресторане "Тенгиз"', price: 300, category: 'Питание', desc: 'Скидка на традиционные блюда и чай в лучшей юрте города', icon: '🍽️' },
  { id: 6, name: 'Аренда кемпинговой палатки на 2 дня', price: 450, category: 'Снаряжение', desc: 'Двухместная влагозащитная палатка для дикого кемпинга', icon: '⛺' }
];

// Helper to deterministically generate a unique coupon code for render/display
const getCouponCode = (purchase) => {
  const itemId = purchase.attraction_id - 100;
  return `MST-${itemId}${purchase.tourist_id}-${1000 + (purchase.id % 9000)}`;
};

// ═══════════════════════════════════════════════════════════
// Per-place knowledge base: unique visit info for smart summaries
// Keys match fallback IDs ('bozjyra','torysh',...) AND DB integer IDs (1,2,...)
// ═══════════════════════════════════════════════════════════
const PLACE_INFO = {
  // Бозжыра
  'bozjyra': {
    optimalHours: '2–3 часа',
    bestTimeOfDay: 'Рассвет или закат — мягкий золотистый свет идеален для фото и панорам',
    warnings: ['Грунтовая дорога, нужен 4×4 внедорожник', 'Нет мобильной связи', 'Нет заправок на последних 100 км', 'Летом жара до 45°C — обязательно запас воды'],
    takeWith: ['Вода (минимум 3 л на человека)', 'Солнцезащитный крем SPF 50+', 'Закрытая обувь с толстой подошвой', 'Головной убор'],
    roadType: 'offroad',
    avgSpeedKmh: 40,
  },
  6: { ref: 'bozjyra' },

  // Торыш
  'torysh': {
    optimalHours: '1–2 часа',
    bestTimeOfDay: 'Утро (7:00–10:00) — низкое солнце красиво подчёркивает текстуру шаров',
    warnings: ['Грунтовая дорога от Шетпе', 'Нет тени — обязательно головной убор', 'Нет воды и магазинов рядом'],
    takeWith: ['Вода (2 л на человека)', 'Кроссовки или треккинговая обувь', 'Солнечные очки'],
    roadType: 'offroad',
    avgSpeedKmh: 45,
  },
  2: { ref: 'torysh' },

  // Шеркала
  'sherkala': {
    optimalHours: '1.5–2.5 часа',
    bestTimeOfDay: 'Первая половина дня — подъём на гору до жары, тень от скал',
    warnings: ['Грунтовая дорога на последнем участке', 'Крутой подъём — не для маленьких детей', 'Нет ограждений на обрыве'],
    takeWith: ['Треккинговая обувь (обязательно)', 'Вода (2 л на человека)', 'Перчатки для подъёма по камням'],
    roadType: 'offroad',
    avgSpeedKmh: 45,
  },
  5: { ref: 'sherkala' },

  // Бекет-Ата
  'beket': {
    optimalHours: '2–3 часа',
    bestTimeOfDay: 'Любое время дня — мечеть открыта, но лучше приезжать до 14:00',
    warnings: ['Необходима закрытая одежда (длинные рукава, штаны)', 'Для женщин — платок на голову', 'Крутой спуск к подземной мечети — физическая подготовка'],
    takeWith: ['Платок и длинная одежда', 'Вода (2 л)', 'Удобная обувь для спуска по лестнице'],
    roadType: 'paved',
    avgSpeedKmh: 80,
  },
  1: { ref: 'beket' },

  // Скальная тропа (Каспий)
  'caspian': {
    optimalHours: '1–2 часа',
    bestTimeOfDay: 'Вечер (17:00–19:00) — закатный свет над морем, ветер стихает',
    warnings: ['Скользкие камни у воды — осторожность', 'Сильный ветер на открытых участках', 'Не купаться в штормовую погоду'],
    takeWith: ['Ветровка', 'Нескользящая обувь', 'Камера для фото заката'],
    roadType: 'paved',
    avgSpeedKmh: 60,
  },
  4: { ref: 'caspian' },
};

// Resolve PLACE_INFO — follows `ref` pointers for DB-ID aliases
const getPlaceInfo = (pointId) => {
  let info = PLACE_INFO[pointId];
  if (info && info.ref) info = PLACE_INFO[info.ref];
  return info || {
    optimalHours: '1–2 часа',
    bestTimeOfDay: 'Утро или вечер',
    warnings: ['Уточните дорожные условия заранее'],
    takeWith: ['Вода', 'Удобная обувь'],
    roadType: 'unknown',
    avgSpeedKmh: 60,
  };
};

// Custom Marker Icon Creator for Leaflet
const createCustomMarkerIcon = (isActiveRoutePoint, isSelected, routeIndex) => {
  const isNumbered = isActiveRoutePoint && routeIndex !== undefined && routeIndex !== -1;
  const numberHtml = isNumbered
    ? `<div class="map-marker-number">${routeIndex + 1}</div>`
    : '';

  return L.divIcon({
    className: 'custom-map-marker-container',
    html: `
      <div class="map-marker-pulse ${isActiveRoutePoint ? 'in-route' : ''}"></div>
      <div class="map-marker-dot ${isActiveRoutePoint ? 'in-route' : ''} ${isSelected ? 'selected' : ''}">
        ${numberHtml}
      </div>
    `,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -15]
  });
};

const generateShortId = () => {
  return Math.random().toString(36).substring(2, 6);
};

// Compress custom routes serialization to fit in Supabase varchar(255) column
const compressRoutes = (routes) => {
  if (!Array.isArray(routes)) return [];
  // Keep only the last 5 custom routes to absolutely guarantee we never exceed 255 characters
  const routesToCompress = routes.slice(-5);
  
  return routesToCompress.map((r, index) => {
    // Map point IDs: convert to DB numbers if possible to save space
    const minifiedPoints = (r.points || []).map(pt => {
      if (typeof pt === 'string') {
        return ROUTE_POINT_TO_DB_ID[pt] || pt;
      }
      return pt;
    });

    // Parse time to store a simple day count
    let days = 1;
    if (r.time) {
      const match = String(r.time).match(/\d+/);
      if (match) days = parseInt(match[0]);
    }

    // Strip 'ai_' prefix to get a short ID
    let shortId = String(r.id || '').replace('ai_', '');
    if (shortId.length > 5) {
      // If it's a long legacy ID (like timestamp), convert to short sequential string to save space
      shortId = String(index + 1);
    }

    // Limit title to 12 characters to save space
    const shortTitle = String(r.title || '').substring(0, 12);

    // Return array format to minimize characters: [id, title, points, days]
    return [
      shortId,
      shortTitle,
      minifiedPoints,
      days
    ];
  });
};

// Decompress custom routes serialization from Supabase varchar(255) column
const decompressRoutes = (compressed, placesList) => {
  if (!Array.isArray(compressed)) return [];
  return compressed.map(r => {
    // 1. Check if it's the new array format: [id, title, points, days]
    if (Array.isArray(r)) {
      const [i, t, p, d] = r;
      const points = p || [];
      const desc = points
        .map(ptId => {
          const dbId = ROUTE_POINT_TO_DB_ID[ptId] || ptId;
          const place = placesList.find(p => p.id === dbId || p.original_id === dbId);
          return place ? place.name : ptId;
        })
        .join(' → ');

      const colors = ['#E4572E', '#10B981', '#3B82F6', '#F59E0B'];
      let charSum = 0;
      const iStr = String(i || '');
      for (let charIdx = 0; charIdx < iStr.length; charIdx++) {
        charSum += iStr.charCodeAt(charIdx);
      }
      const color = colors[charSum % colors.length];
      const days = d || 1;
      const timeWord = (days === 1) ? '1 день' : (days < 5 ? `${days} дня` : `${days} дней`);

      return {
        id: `ai_${i}`,
        title: t || 'ИИ-Маршрут',
        desc: desc || 'Кастомный маршрут',
        points: points,
        time: timeWord,
        color: color
      };
    }

    // 2. Check if legacy uncompressed format is loaded
    if (r && typeof r === 'object' && r.points && !r.p) {
      return r;
    }

    // 3. Otherwise, it is the compressed object format: { i, t, p, d }
    if (r && typeof r === 'object') {
      const points = r.p || [];
      const desc = points
        .map(ptId => {
          const dbId = ROUTE_POINT_TO_DB_ID[ptId] || ptId;
          const place = placesList.find(p => p.id === dbId || p.original_id === dbId);
          return place ? place.name : ptId;
        })
        .join(' → ');

      const colors = ['#E4572E', '#10B981', '#3B82F6', '#F59E0B'];
      let charSum = 0;
      const iStr = String(r.i || '');
      for (let charIdx = 0; charIdx < iStr.length; charIdx++) {
        charSum += iStr.charCodeAt(charIdx);
      }
      const color = colors[charSum % colors.length];
      const days = r.d || 1;
      const timeWord = (days === 1) ? '1 день' : (days < 5 ? `${days} дня` : `${days} дней`);

      return {
        id: `ai_${r.i}`,
        title: r.t || 'ИИ-Маршрут',
        desc: desc || 'Кастомный маршрут',
        points: points,
        time: timeWord,
        color: color
      };
    }

    return null;
  }).filter(Boolean);
};

// Calculate route distance dynamically along polyline path (metres -> km)
const calculateRouteDistance = (coords) => {
  if (!coords || coords.length < 2) return 0;
  let dist = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    dist += haversineDistance(
      coords[i][0], coords[i][1],
      coords[i+1][0], coords[i+1][1]
    );
  }
  return Math.round(dist / 1000); // metres -> km
};

// Get a fallback route leg estimate using straight-line haversine distance
const getFallbackLeg = (fromCoords, toCoords, avgSpeed = 60) => {
  if (!fromCoords || !toCoords) return null;
  const distM = haversineDistance(fromCoords[0], fromCoords[1], toCoords[0], toCoords[1]);
  const distKm = Math.round(distM / 1000);
  const durationMin = Math.round((distKm / avgSpeed) * 60);
  return {
    distance_km: distKm,
    duration_min: Math.max(5, durationMin)
  };
};

// Connect the snapped road coordinates directly to the tourist markers
const connectSnapsToMarkers = (snapped, markers) => {
  if (!snapped || snapped.length === 0) return markers;
  if (!markers || markers.length === 0) return snapped;

  let result = [...snapped];

  // Prepend first marker if it's not already close to the start of the path
  const firstMarker = markers[0];
  const firstSnap = result[0];
  if (haversineDistance(firstMarker[0], firstMarker[1], firstSnap[0], firstSnap[1]) > 50) {
    result.unshift(firstMarker);
  }

  // Append last marker if it's not already close to the end of the path
  const lastMarker = markers[markers.length - 1];
  const lastSnap = result[result.length - 1];
  if (haversineDistance(lastMarker[0], lastMarker[1], lastSnap[0], lastSnap[1]) > 50) {
    result.push(lastMarker);
  }

  // For intermediate markers, find their closest points in the road geometry and insert them as spurs
  for (let i = 1; i < markers.length - 1; i++) {
    const marker = markers[i];
    let minIndex = -1;
    let minDistance = Infinity;

    for (let j = 0; j < result.length; j++) {
      const pt = result[j];
      const dist = haversineDistance(marker[0], marker[1], pt[0], pt[1]);
      if (dist < minDistance) {
        minDistance = dist;
        minIndex = j;
      }
    }

    if (minIndex !== -1 && minDistance > 50) {
      // Insert marker, then return to the same road point to continue
      result.splice(minIndex + 1, 0, marker, result[minIndex]);
    }
  }

  return result;
};

// Map controller to fit bounds
function MapController({ activeRoutePoints }) {
  const map = useMap();
  useEffect(() => {
    if (activeRoutePoints && activeRoutePoints.length > 0) {
      map.fitBounds(activeRoutePoints, { padding: [50, 50] });
    }
  }, [activeRoutePoints, map]);
  return null;
}

// Component to grab Leaflet map reference
function MapInstanceSetter({ setMapInstance }) {
  const map = useMap();
  useEffect(() => {
    setMapInstance(map);
  }, [map, setMapInstance]);
  return null;
}

export default function App() {
  const [view, setView] = useState('splash');
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [activeCategory, setActiveCategory] = useState('Все');
  const [activeNav, setActiveNav] = useState('explore');
  const [selectedMapPoint, setSelectedMapPoint] = useState(null);
  const [activeRoute, setActiveRoute] = useState(null);
  const [isRoutesDrawerOpen, setIsRoutesDrawerOpen] = useState(false);
  const [mapInstance, setMapInstance] = useState(null);
  const [mapSearchQuery, setMapSearchQuery] = useState('');
  const mapCarouselRef = useRef(null);
  const [customRoutes, setCustomRoutes] = useState([]);
  const [activeRoutesTab, setActiveRoutesTab] = useState('premade'); // 'premade' | 'ai'
  const [aiDays, setAiDays] = useState('2');
  const [aiInterests, setAiInterests] = useState(['Природа']);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStatusMessage, setAiStatusMessage] = useState('');
  const [aiRouteMode, setAiRouteMode] = useState('interests'); // 'interests' | 'manual'
  const [aiSelectedPlaces, setAiSelectedPlaces] = useState([]);
  const [actualRouteGeometry, setActualRouteGeometry] = useState([]);
  const [isRoutingLoading, setIsRoutingLoading] = useState(false);
  const [routeLegsData, setRouteLegsData] = useState([]); // [{distance_km, duration_min}, ...]
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);

  const [flashTimer, setFlashTimer] = useState({ h: 2, m: 12, s: 56 });

  useEffect(() => {
    if (view !== 'home') return undefined;
    const interval = setInterval(() => {
      setFlashTimer((prev) => {
        let { h, m, s } = prev;
        s -= 1;
        if (s < 0) { s = 59; m -= 1; }
        if (m < 0) { m = 59; h -= 1; }
        if (h < 0) { h = 23; m = 59; s = 59; }
        return { h, m, s };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [view]);

  // Auth state
  const [authMode, setAuthMode] = useState('register'); // 'register' | 'login'
  const [authStep, setAuthStep] = useState(1); // 1, 2, 3
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [touristData, setTouristData] = useState(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [isInitializing, setIsInitializing] = useState(true);
  const [visitedPlaceIds, setVisitedPlaceIds] = useState([]);
  const [likedPlaceIds, setLikedPlaceIds] = useState([]);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  // Role selector state
  const [selectedRole, setSelectedRole] = useState('tourist'); // 'tourist' | 'guide' | 'business'

  // B2B & Guide dashboard states
  const [commercialOrg, setCommercialOrg] = useState(null); // row from commercial_orgs
  const [guideClients, setGuideClients] = useState([]); // list of bookings
  const [businessCoupons, setBusinessCoupons] = useState([]); // list of purchased coupons
  const [businessRedeemCode, setBusinessRedeemCode] = useState('');
  const [isB2bLoading, setIsB2bLoading] = useState(false);
  const [b2bTab, setB2bTab] = useState('stats'); // 'stats' | 'settings' | 'clients'
  
  // List of all guides for tourists to browse
  const [allGuides, setAllGuides] = useState([]);

  // Akimat dashboard states
  const [akimatTourists, setAkimatTourists] = useState([]);
  const [akimatVisits, setAkimatVisits] = useState([]);
  const [akimatOrgs, setAkimatOrgs] = useState([]);
  const [isAkimatLoading, setIsAkimatLoading] = useState(false);
  const [akimatTab, setAkimatTab] = useState('analytics'); // 'analytics' | 'tourists' | 'visits'
  const [akimatSearch, setAkimatSearch] = useState('');
  const [akimatFilterRole, setAkimatFilterRole] = useState('all');
  const [akimatPasscode, setAkimatPasscode] = useState('');

  // Shop state
  const [purchasedCoupons, setPurchasedCoupons] = useState([]);
  const [isShopLoading, setIsShopLoading] = useState(false);
  const [activeShopTab, setActiveShopTab] = useState('vitrina'); // 'vitrina' | 'coupons' | 'guides'
  const [selectedShopItemQr, setSelectedShopItemQr] = useState(null);
  
  // App Data State
  const [places, setPlaces] = useState(FALLBACK_PLACES);

  const filteredPlaces = useMemo(
    () => places.filter(p => activeCategory === 'Все' || p.category === activeCategory),
    [places, activeCategory]
  );

  const flashDealPlaces = useMemo(
    () => filteredPlaces.filter(p => p.rating >= 4.8).slice(0, 3),
    [filteredPlaces]
  );

  // Centralized useEffect to load visits & purchases when touristData.id changes
  useEffect(() => {
    if (!touristData?.id) {
      setVisitedPlaceIds([]);
      setPurchasedCoupons([]);
      setCommercialOrg(null);
      setGuideClients([]);
      setBusinessCoupons([]);
      return;
    }
    
    const loadUserData = async () => {
      try {
        const { data: visits } = await supabase
          .from('tourist_visits')
          .select('attraction_id')
          .eq('tourist_id', touristData.id)
          .eq('visit_status', 'посещено');
        if (visits) {
          setVisitedPlaceIds(visits.map(v => v.attraction_id));
        }

        // For regular tourists, load coupons & active bookings
        if (touristData.group_type !== 'guide' && touristData.group_type !== 'business') {
          const { data: purchases } = await supabase
            .from('tourist_visits')
            .select('*')
            .eq('tourist_id', touristData.id)
            .in('visit_status', ['purchased', 'booked', 'active', 'completed']);
          if (purchases) {
            setPurchasedCoupons(purchases);
          }
          
          // Also fetch available guides
          const { data: guides } = await supabase
            .from('commercial_orgs')
            .select('*')
            .eq('service_type', 'Guide');
          if (guides) {
            setAllGuides(guides);
          }
        }
        
        // For guides and business partners
        let isB2bUser = false;
        let b2bRole = null;
        if (touristData.phone_number !== '+70000000000') {
          const { data: tempOrg } = await supabase
            .from('commercial_orgs')
            .select('service_type')
            .eq('contacts', touristData.phone_number)
            .maybeSingle();
          if (tempOrg) {
            isB2bUser = true;
            b2bRole = tempOrg.service_type === 'Guide' ? 'guide' : 'business';
          }
        }

        if (isB2bUser) {
          let { data: org } = await supabase
            .from('commercial_orgs')
            .select('*')
            .eq('contacts', touristData.phone_number)
            .maybeSingle();
            
          if (!org) {
            // Create fallback org if none exists
            const { data: newOrg, error: orgErr } = await supabase
              .from('commercial_orgs')
              .insert([{
                name: touristData.full_name,
                service_type: b2bRole === 'guide' ? 'Guide' : 'Cafe',
                specialization: b2bRole === 'guide' ? 'Экскурсии' : 'Кафе',
                service_cost: b2bRole === 'guide' ? 10000 : 500,
                contacts: touristData.phone_number
              }])
              .select()
              .single();
            if (!orgErr && newOrg) org = newOrg;
          }
          
          if (org) {
            setCommercialOrg(org);
            
            if (b2bRole === 'guide') {
              // Load guide clients
              const { data: bookings } = await supabase
                .from('tourist_visits')
                .select('*')
                .eq('attraction_id', 200 + org.id);
              if (bookings) {
                const touristIds = bookings.map(b => b.tourist_id);
                if (touristIds.length > 0) {
                  const { data: clientTourists } = await supabase
                    .from('tourists')
                    .select('id, full_name, phone_number, group_type, arrival_date')
                    .in('id', touristIds);
                  
                  const mappedBookings = bookings.map(b => {
                    const ct = clientTourists?.find(t => t.id === b.tourist_id);
                    return {
                      ...b,
                      client: ct || { full_name: 'Анонимный турист', phone_number: 'Не указан' }
                    };
                  });
                  setGuideClients(mappedBookings);
                } else {
                  setGuideClients([]);
                }
              }
            } else if (b2bRole === 'business') {
              // Load business coupons
              const { data: purchases } = await supabase
                .from('tourist_visits')
                .select('*')
                .in('visit_status', ['purchased', 'redeemed']);
              
              if (purchases) {
                const touristIds = purchases.map(p => p.tourist_id);
                if (touristIds.length > 0) {
                  const { data: clientTourists } = await supabase
                    .from('tourists')
                    .select('id, full_name, phone_number')
                    .in('id', touristIds);
                  
                  const mappedPurchases = purchases.map(p => {
                    const ct = clientTourists?.find(t => t.id === p.tourist_id);
                    return {
                      ...p,
                      client: ct || { full_name: 'Покупатель', phone_number: '' }
                    };
                  });
                  setBusinessCoupons(mappedPurchases);
                } else {
                  setBusinessCoupons([]);
                }
              }
            }
          }
        }

        // For Akimat
        if (touristData.phone_number === '+70000000000') {
          setIsAkimatLoading(true);
          const { data: tourists } = await supabase.from('tourists').select('*');
          const { data: visits } = await supabase.from('tourist_visits').select('*');
          const { data: orgs } = await supabase.from('commercial_orgs').select('*');
          
          if (tourists) setAkimatTourists(tourists);
          if (visits) {
            const mappedVisits = visits.map(v => {
              const ct = tourists?.find(t => t.id === v.tourist_id);
              let attractionName = 'Неизвестное место';
              if (v.attraction_id >= 200) {
                const gId = v.attraction_id - 200;
                const guideOrg = orgs?.find(o => o.id === gId);
                attractionName = `Гид: ${guideOrg?.name || 'Индивидуальный гид'}`;
              } else if (v.attraction_id >= 100) {
                const sId = v.attraction_id - 100;
                const shopItem = SHOP_ITEMS.find(s => s.id === sId);
                attractionName = `Купон: ${shopItem?.name || 'Бонус'}`;
              } else {
                const attractionObj = places.find(p => p.id === v.attraction_id || p.original_id === v.attraction_id);
                attractionName = attractionObj?.name || `Локация #${v.attraction_id}`;
              }
              return {
                ...v,
                clientName: ct?.full_name || 'Анонимный турист',
                clientPhone: ct?.phone_number || 'Не указан',
                attractionName
              };
            });
            setAkimatVisits(mappedVisits);
          }
          if (orgs) setAkimatOrgs(orgs);
          setIsAkimatLoading(false);
        }
      } catch (err) {
        console.error("Failed to load user visits/purchases/B2B:", err);
      }
    };
    
    loadUserData();
  }, [touristData?.id]);

  // Load custom routes from DB on touristData change
  useEffect(() => {
    if (touristData?.passport_data) {
      try {
        const parsed = JSON.parse(touristData.passport_data);
        const decompressed = decompressRoutes(parsed, places);
        setCustomRoutes(decompressed);
      } catch (e) {
        console.error("Error parsing passport_data as custom routes:", e);
        setCustomRoutes([]);
      }
    } else {
      setCustomRoutes([]);
    }
  }, [touristData, places]);

  // Auto-scroll the map carousel to highlighted place card
  useEffect(() => {
    if (selectedMapPoint && mapCarouselRef.current) {
      const selectedCard = mapCarouselRef.current.querySelector(`[data-place-id="${selectedMapPoint.id}"]`);
      if (selectedCard) {
        selectedCard.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    }
  }, [selectedMapPoint]);

  const activeRouteCoordinates = useMemo(() => {
    if (!activeRoute) return [];
    const allRoutes = [...ROUTES, ...customRoutes];
    const route = allRoutes.find(r => r.id === activeRoute);
    if (!route) return [];
    
    const pointsCoords = route.points
      .map(ptId => {
        const dbId = ROUTE_POINT_TO_DB_ID[ptId] || ptId;
        const place = places.find(p => p.original_id === dbId || p.id === dbId);
        if (!place) return null;
        return parseGpsCoordinates(place.location);
      })
      .filter(coords => coords !== null)
      .map(coords => [coords.lat, coords.lng]);

    if (pointsCoords.length === 0) return [];

    // Prepend Aktau starting point (43.648056, 51.172222) if the first point is not already Aktau
    const aktau = [43.648056, 51.172222];
    const distToFirst = haversineDistance(aktau[0], aktau[1], pointsCoords[0][0], pointsCoords[0][1]);
    if (distToFirst > 1000) {
      return [aktau, ...pointsCoords];
    }
    return pointsCoords;
  }, [activeRoute, customRoutes, places]);

  // OpenStreetMap/OSRM Road-Snapping Hook for Premium Route Tracking
  useEffect(() => {
    if (activeRouteCoordinates.length < 2) {
      setActualRouteGeometry([]);
      setRouteLegsData([]);
      return;
    }

    // Set straight lines immediately as a fast visual fallback
    setActualRouteGeometry(activeRouteCoordinates);
    setRouteLegsData([]);
    let active = true;

    const fetchRoadSnappedRoute = async () => {
      setIsRoutingLoading(true);
      try {
        const osrmCoords = activeRouteCoordinates.map(coord => `${coord[1]},${coord[0]}`).join(';');
        const url = `https://router.project-osrm.org/route/v1/driving/${osrmCoords}?overview=full&geometries=geojson&steps=false`;
        
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(`OSRM API error: ${res.status}`);
        }
        
        const data = await res.json();
        if (active && data.code === 'Ok' && data.routes && data.routes[0]) {
          const route = data.routes[0];
          if (route.geometry?.coordinates) {
            const snapped = route.geometry.coordinates.map(coord => [coord[1], coord[0]]);
            const connected = connectSnapsToMarkers(snapped, activeRouteCoordinates);
            setActualRouteGeometry(connected);
          }
          // Extract per-leg distance (m) and duration (s) from OSRM response
          if (route.legs && Array.isArray(route.legs)) {
            const legs = route.legs.map(leg => ({
              distance_km: Math.round(leg.distance / 1000),
              duration_min: Math.round(leg.duration / 60),
            }));
            setRouteLegsData(legs);
          }
        }
      } catch (err) {
        console.error("Road snapping failed, using straight-line path fallback:", err);
      } finally {
        if (active) {
          setIsRoutingLoading(false);
        }
      }
    };

    fetchRoadSnappedRoute();

    return () => {
      active = false;
    };
  }, [activeRouteCoordinates]);

  // Delete a custom route directly from DB
  const handleDeleteCustomRoute = async (routeId, e) => {
    e.stopPropagation();
    if (!touristData) return;
    
    const updatedRoutes = customRoutes.filter(r => r.id !== routeId);
    try {
      const compressed = compressRoutes(updatedRoutes);
      const { error } = await supabase
        .from('tourists')
        .update({ passport_data: JSON.stringify(compressed) })
        .eq('id', touristData.id);
        
      if (error) throw error;
      
      const decompressed = decompressRoutes(compressed, places);
      setCustomRoutes(decompressed);
      setTouristData(prev => ({ ...prev, passport_data: JSON.stringify(compressed) }));
      
      if (activeRoute === routeId) {
        setActiveRoute(null);
      }
    } catch (err) {
      console.error("Failed to delete custom route", err);
    }
  };

  // Generate customized route using Groq Llama 3 API
  const handleGenerateAiRoute = async () => {
    if (aiRouteMode === 'interests' && aiInterests.length === 0) {
      alert("Выберите хотя бы один интерес!");
      return;
    }
    if (aiRouteMode === 'manual' && aiSelectedPlaces.length < 2) {
      alert("Выберите хотя бы 2 места для создания маршрута!");
      return;
    }
    
    setAiLoading(true);
    setAiStatusMessage("Анализируем доступные локации Мангистау...");
    
    try {
      const placesList = places.map(p => ({
        id: p.id,
        name: p.name,
        category: p.category,
        description: p.description
      }));
      
      const apiKey = import.meta.env.VITE_GROQ_API_KEY;
      if (!apiKey) {
        throw new Error("Ключ API Groq не найден. Пожалуйста, проверьте файл .env.");
      }
      
      setAiStatusMessage("Создаем оптимальный маршрут с ИИ...");

      const messages = aiRouteMode === 'interests'
        ? [
            {
              role: "system",
              content: `Ты — эксперт-проводник по Мангистауской области, Казахстан.
Твоя задача — составить оптимальный туристический маршрут на основе предоставленного списка мест.
Отвечай ТОЛЬКО в формате JSON, без какого-либо дополнительного текста, разметки markdown или пояснений.
Формат ответа должен быть строго валидным JSON-объектом:
{
  "title": " Catchy title of the route ",
  "desc": " Short description of the route ",
  "points": ["place_id_1", "place_id_2", ...],
  "time": " Duration (e.g. '2 дня') ",
  "color": " Hex color for route line (e.g. '#E4572E') "
}
Используй в массиве "points" только id мест из списка предоставленных! Включай от 2 до 5 мест.`
            },
            {
              role: "user",
              content: `Составь маршрут для путешествия:
- Количество дней: ${aiDays}
- Интересы: ${aiInterests.join(', ')}
- Состав группы: ${touristData?.group_type || 'соло'}

Список доступных мест:
${JSON.stringify(placesList)}`
            }
          ]
        : [
            {
              role: "system",
              content: `Ты — эксперт-проводник по Мангистауской области, Казахстан.
Твоя задача — составить оптимальный туристический маршрут из перечня мест, выбранных пользователем.
Упорядочи эти места географически так, чтобы минимизировать время в пути, и верни их в массиве "points".
Отвечай ТОЛЬКО в формате JSON, без какого-либо дополнительного текста, разметки markdown или пояснений.
Формат ответа должен быть строго валидным JSON-объектом:
{
  "title": " Запоминающееся название маршрута ",
  "desc": " Краткое интересное описание маршрута, объединяющее эти места ",
  "points": ["place_id_1", "place_id_2", ...],
  "time": " Продолжительность поездки (например, '2 дня' или '1 день') ",
  "color": " Hex color (например, '#E4572E') "
}
Используй в массиве "points" ТОЛЬКО те ID мест, которые перечислил пользователь, расположив их в оптимальном географическом порядке!`
            },
            {
              role: "user",
              content: `Составь маршрут для путешествия:
- Количество дней: ${aiDays}
- Состав группы: ${touristData?.group_type || 'соло'}
- Места, которые нужно ОБЯЗАТЕЛЬНО включить в маршрут (и расположить оптимально):
${JSON.stringify(places.filter(p => aiSelectedPlaces.includes(p.id)).map(p => ({
  id: p.id,
  name: p.name,
  category: p.category,
  description: p.description
})))}`
            }
          ];
      
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: messages,
          temperature: 0.3,
          response_format: { type: "json_object" }
        })
      });
      
      if (!response.ok) {
        throw new Error(`Ошибка API: ${response.status} ${response.statusText}`);
      }
      
      const resData = await response.json();
      const text = resData.choices?.[0]?.message?.content || "";
      
      setAiStatusMessage("Синхронизируем маршрут с базой данных...");
      
      let cleanedText = text.trim();
      if (cleanedText.startsWith("```")) {
        cleanedText = cleanedText.replace(/^```(json)?/, "").replace(/```$/, "").trim();
      }
      
      const newRouteData = JSON.parse(cleanedText);
      
      if (!newRouteData.title || !newRouteData.points || !Array.isArray(newRouteData.points)) {
        throw new Error("Неверный формат ответа от ИИ.");
      }

      // Ensure manual mode strictly preserves selected points sorted geographically by AI
      let finalPoints = newRouteData.points.filter(pt => places.some(p => p.id === pt));
      if (aiRouteMode === 'manual') {
        const validSelected = aiSelectedPlaces.filter(id => places.some(p => p.id === id));
        const ordered = validSelected.sort((a, b) => {
          const idxA = newRouteData.points.indexOf(a);
          const idxB = newRouteData.points.indexOf(b);
          if (idxA === -1 && idxB === -1) return 0;
          if (idxA === -1) return 1;
          if (idxB === -1) return -1;
          return idxA - idxB;
        });
        finalPoints = ordered.length > 0 ? ordered : validSelected;
      }
      
      const newRoute = {
        id: `ai_${generateShortId()}`,
        title: newRouteData.title,
        desc: newRouteData.desc || 'Кастомный ИИ маршрут',
        points: finalPoints,
        time: newRouteData.time || `${aiDays} дня`,
        color: newRouteData.color || '#E4572E'
      };
      
      if (newRoute.points.length === 0) {
        throw new Error("ИИ сгенерировал пустой маршрут без совпадений мест.");
      }
      
      const updatedRoutes = [...customRoutes, newRoute];
      const compressed = compressRoutes(updatedRoutes);
      
      const { error: updateErr } = await supabase
        .from('tourists')
        .update({ passport_data: JSON.stringify(compressed) })
        .eq('id', touristData.id);
        
      if (updateErr) throw updateErr;
      
      const decompressed = decompressRoutes(compressed, places);
      setCustomRoutes(decompressed);
      setTouristData(prev => ({ ...prev, passport_data: JSON.stringify(compressed) }));
      setActiveRoute(newRoute.id);
      setIsRoutesDrawerOpen(false);
      setSelectedMapPoint(null);
      setIsSummaryOpen(true);
      
      const firstPlace = places.find(p => p.id === newRoute.points[0]);
      if (firstPlace && mapInstance) {
        const coords = parseGpsCoordinates(firstPlace.location);
        if (coords) {
          mapInstance.flyTo([coords.lat, coords.lng], 10, { duration: 1.5 });
        }
      }
      
    } catch (err) {
      console.error(err);
      alert(`Не удалось сгенерировать маршрут: ${err.message}`);
    } finally {
      setAiLoading(false);
      setAiStatusMessage("");
    }
  };

  const [regForm, setRegForm] = useState({
    full_name: '',
    phone_number: '+',
    origin_country: '',
    origin_city: '',
    group_type: 'соло',
    family_size: '',
    arrival_date: '',
    specialization: '',
    service_cost: ''
  });

  // Initial load
  useEffect(() => {
    const initAuth = async () => {
      const storedId = sessionStorage.getItem('touristId');
      if (storedId) {
        try {
          const { data: tourist } = await supabase
            .from('tourists')
            .select('*')
            .eq('id', storedId)
            .single();
          if (tourist) {
            setTouristData(tourist);
            setBalance(tourist.coins || 0);
            
            // Dynamic routing on init
            if (tourist.phone_number === '+70000000000') {
              setView('akimat_dashboard');
            } else {
              // Fetch commercial org by phone number
              const { data: org } = await supabase
                .from('commercial_orgs')
                .select('service_type')
                .eq('contacts', tourist.phone_number)
                .maybeSingle();
              if (org) {
                if (org.service_type === 'Guide') {
                  setView('guide_dashboard');
                } else {
                  setView('business_dashboard');
                }
              } else {
                setView('home');
              }
            }
          }
        } catch (err) {
          console.error("Failed to fetch tourist data", err);
        }
      }
      setIsInitializing(false);
    };

    const loadAttractions = async () => {
      try {
        const { data: attractions, error } = await supabase.from('attractions').select('*');
        if (!error && attractions && attractions.length > 0) {
          const images = ['/bozzhyra.png', '/torysh.png', '/caspian.png'];
          const mapped = attractions.map((item, idx) => ({
            id: item.id || `place_${idx}`,
            name: item.name || 'Неизвестное место',
            location: item.gps_coordinates || 'Мангистау',
            category: 'Природа',
            rating: parseFloat(item.rating_info) || 5.0,
            reviews: item.reviews_2gis || '1k+',
            distance: '100 км', // Placeholder
            image: images[idx % images.length], // Fallback cycle
            description: item.description || 'Описание отсутствует',
            temp: '+25°C',
            wind: '10 м/с',
            original_id: item.id
          }));
          setPlaces(mapped);
        }
      } catch(err) {
        console.error("Failed to fetch attractions", err);
      }
    };

    initAuth();
    loadAttractions();
  }, []);

  const handleRegChange = (e) => {
    setRegForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleAkimatLogin = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      if (akimatPasscode !== 'akimat777') {
        throw new Error('Неверный код доступа Акимата');
      }

      // Check if Akimat user already exists
      const { data: existingTourist, error: findErr } = await supabase
        .from('tourists')
        .select('*')
        .eq('phone_number', '+70000000000')
        .maybeSingle();

      if (findErr) throw findErr;

      let tourist = existingTourist;

      if (!tourist) {
        // Automatically create default Akimat user
        const { data: newTourist, error: regErr } = await supabase
          .from('tourists')
          .insert([{
            full_name: 'Представитель Акимата',
            phone_number: '+70000000000',
            origin_country: 'Казахстан',
            origin_city: 'Актау',
            group_type: 'соло',
            family_size: null,
            arrival_date: new Date().toISOString().split('T')[0]
          }])
          .select()
          .single();

        if (regErr) throw regErr;
        tourist = newTourist;
      }

      sessionStorage.setItem('touristId', tourist.id);
      setTouristData(tourist);
      setBalance(tourist.coins || 0);
      setView('akimat_dashboard');
    } catch (err) {
      setAuthError(err.message || 'Ошибка входа Акимата');
    } finally {
      setAuthLoading(false);
    }
  };

  // Step 1: Send OTP to phone (DEMO MODE)
  const handleSendOtp = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      if (selectedRole === 'akimat' && akimatPasscode !== 'akimat777') {
        throw new Error('Неверный код доступа Акимата');
      }
      // Имитация отправки SMS (Supabase требует платного провайдера типа Twilio для реальных SMS)
      // Для хакатона мы делаем "демо-режим"
      await new Promise(resolve => setTimeout(resolve, 1200)); 
      setOtpSent(true);
      // Подсказка для демо
      setAuthError('ДЕМО-РЕЖИМ: Введите код 123456');
    } catch (err) {
      setAuthError(err.message || 'Не удалось отправить SMS');
    } finally {
      setAuthLoading(false);
    }
  };

  // Step 1b: Verify OTP (DEMO MODE)
  const handleVerifyOtp = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      // Имитация проверки (принимаем только 123456)
      if (otpCode !== '123456') {
        throw new Error('Неверный код. Для демо используйте 123456');
      }

      if (authMode === 'login') {
        // Login: ищем пользователя напрямую в таблице tourists по номеру телефона
        const { data: tourist, error } = await supabase
          .from('tourists')
          .select('*')
          .eq('phone_number', regForm.phone_number)
          .single();

        if (error || !tourist) {
          throw new Error('Пользователь с таким номером не найден');
        }

        if (tourist.phone_number === '+70000000000' && akimatPasscode !== 'akimat777') {
          throw new Error('Для входа под учетной записью Акимата требуется верный код доступа');
        }

        sessionStorage.setItem('touristId', tourist.id);
        setTouristData(tourist);
        setBalance(tourist.coins || 0);
        
        // Dynamic routing
        if (tourist.phone_number === '+70000000000') {
          setView('akimat_dashboard');
        } else {
          const { data: org } = await supabase
            .from('commercial_orgs')
            .select('service_type')
            .eq('contacts', tourist.phone_number)
            .maybeSingle();
          if (org) {
            if (org.service_type === 'Guide') {
              setView('guide_dashboard');
            } else {
              setView('business_dashboard');
            }
          } else {
            setView('home');
          }
        }
      } else {
        // Registration: proceed to step 2
        setAuthStep(2);
      }
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  // Step 3: Final registration — write tourist data to DB
  const handleFinishRegistration = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      // Проверка, не зарегистрирован ли уже этот номер
      const { data: existingUser } = await supabase
        .from('tourists')
        .select('id')
        .eq('phone_number', regForm.phone_number)
        .single();

      if (existingUser) {
        throw new Error('Этот номер телефона уже зарегистрирован');
      }

      const groupTypeValue = selectedRole === 'tourist' ? regForm.group_type : selectedRole;

      const { data: tourist, error: dbErr } = await supabase
        .from('tourists')
        .insert([{
          full_name: regForm.full_name,
          phone_number: regForm.phone_number,
          origin_country: selectedRole === 'tourist' ? regForm.origin_country : 'Казахстан',
          origin_city: selectedRole === 'tourist' ? regForm.origin_city : 'Актау',
          group_type: selectedRole === 'tourist' ? regForm.group_type : 'соло',
          family_size: (selectedRole === 'tourist' && regForm.group_type === 'семья') ? parseInt(regForm.family_size) || null : null,
          arrival_date: selectedRole === 'tourist' ? (regForm.arrival_date || new Date().toISOString().split('T')[0]) : new Date().toISOString().split('T')[0]
        }])
        .select()
        .single();

      if (dbErr) throw dbErr;

      // Create profile in commercial_orgs if Guide or Business
      if (selectedRole === 'guide' || selectedRole === 'business') {
        const { error: orgErr } = await supabase
          .from('commercial_orgs')
          .insert([{
            name: regForm.full_name,
            service_type: selectedRole === 'guide' ? 'Guide' : (regForm.specialization || 'Cafe'),
            specialization: regForm.specialization || (selectedRole === 'guide' ? 'Пешие экскурсии' : 'Кафе'),
            service_cost: parseInt(regForm.service_cost) || (selectedRole === 'guide' ? 200 : 500),
            contacts: regForm.phone_number
          }]);
        if (orgErr) console.error("Error creating B2B/Guide profile:", orgErr);
      }

      sessionStorage.setItem('touristId', tourist.id);
      setTouristData(tourist);
      setBalance(tourist.coins || 0);
      
      // Dynamic routing
      if (selectedRole === 'guide') {
        setView('guide_dashboard');
      } else if (selectedRole === 'business') {
        setView('business_dashboard');
      } else if (selectedRole === 'akimat') {
        setView('akimat_dashboard');
      } else {
        setView('home');
      }
    } catch (err) {
      setAuthError(err.message || 'Ошибка сохранения данных');
    } finally {
      setAuthLoading(false);
    }
  };

  const resetAuth = () => {
    setAuthStep(1);
    setOtpSent(false);
    setOtpCode('');
    setAuthError('');
  };

  const handleLogout = async () => {
    sessionStorage.removeItem('touristId');
    setTouristData(null);
    setBalance(0);
    setVisitedPlaceIds([]);
    setCommercialOrg(null);
    setGuideClients([]);
    setBusinessCoupons([]);
    resetAuth();
    setAuthMode('login'); // default to login when they sign out
    setView('register'); // auth screen
    
    // We should also clear Supabase Auth session if we were using it for SMS
    try {
      await supabase.auth.signOut();
    } catch(e) {}
  };

  // B2B & Guides helper functions
  const handleSaveCommercialOrg = async (e) => {
    e.preventDefault();
    if (!commercialOrg) return;
    setIsB2bLoading(true);
    try {
      const { error } = await supabase
        .from('commercial_orgs')
        .update({
          name: commercialOrg.name,
          specialization: commercialOrg.specialization,
          service_cost: parseInt(commercialOrg.service_cost) || 0,
          contacts: commercialOrg.contacts
        })
        .eq('id', commercialOrg.id);
      if (error) throw error;
      alert("Настройки сохранены успешно!");
    } catch(err) {
      console.error(err);
      alert("Ошибка сохранения: " + err.message);
    } finally {
      setIsB2bLoading(false);
    }
  };

  const handleUpdateVisitStatus = async (visitId, newStatus) => {
    try {
      const { error } = await supabase
        .from('tourist_visits')
        .update({ visit_status: newStatus })
        .eq('id', visitId);
      if (error) throw error;
      
      setGuideClients(prev => prev.map(b => b.id === visitId ? { ...b, visit_status: newStatus } : b));
      alert(`Статус поездки изменен на: ${newStatus === 'active' ? 'В процессе' : 'Завершен'}`);
    } catch(err) {
      console.error(err);
      alert("Не удалось обновить статус: " + err.message);
    }
  };

  const handleRedeemCoupon = async () => {
    if (!businessRedeemCode.trim()) return alert("Введите код купона!");
    setIsB2bLoading(true);
    try {
      const { data: purchases, error } = await supabase
        .from('tourist_visits')
        .select('*')
        .eq('visit_status', 'purchased');
        
      if (error) throw error;
      
      const matched = purchases?.find(p => getCouponCode(p) === businessRedeemCode.trim());
      if (!matched) {
        throw new Error("Купон не найден или уже был погашен.");
      }
      
      const { error: updateErr } = await supabase
        .from('tourist_visits')
        .update({ visit_status: 'redeemed' })
        .eq('id', matched.id);
        
      if (updateErr) throw updateErr;
      
      setBusinessCoupons(prev => prev.map(p => p.id === matched.id ? { ...p, visit_status: 'redeemed' } : p));
      setBusinessRedeemCode('');
      alert("Купон успешно верифицирован и погашен!");
    } catch(err) {
      alert("Ошибка: " + err.message);
    } finally {
      setIsB2bLoading(false);
    }
  };

  const handleBookGuide = async (guide) => {
    if (!touristData) return alert("Пожалуйста, войдите в систему.");
    
    setIsShopLoading(true);
    try {
      // Insert booking without coin deduction
      const { data: bookingData, error: bookingErr } = await supabase
        .from('tourist_visits')
        .insert([{
          tourist_id: touristData.id,
          attraction_id: 200 + guide.id,
          visit_status: 'booked',
          visit_date: new Date().toISOString().split('T')[0]
        }])
        .select()
        .single();
      if (bookingErr) throw bookingErr;
      
      // Refresh purchased coupons
      const { data: updatedPurchases } = await supabase
        .from('tourist_visits')
        .select('*')
        .eq('tourist_id', touristData.id);
        
      if (updatedPurchases) {
        setPurchasedCoupons(updatedPurchases.filter(p => p.visit_status === 'purchased' || p.visit_status === 'booked' || p.visit_status === 'active' || p.visit_status === 'completed'));
      }
      
      alert(`Успешно!\nВы забронировали гида "${guide.name}". Стоимость услуг: ${guide.service_cost} ₸.\nОплата производится напрямую гиду при встрече. Гид увидит вашу заявку в своей панели.`);
    } catch(err) {
      console.error(err);
      alert("Ошибка при бронировании гида: " + err.message);
    } finally {
      setIsShopLoading(false);
    }
  };

  const handleBuyItem = async (item) => {
    if (!touristData) return alert("Пожалуйста, войдите в систему для совершения покупки.");
    
    const oldCoins = touristData.coins || 0;
    if (oldCoins < item.price) {
      alert("Недостаточно монет для покупки этого бонуса!");
      return;
    }
    
    setIsShopLoading(true);
    try {
      const newCoins = oldCoins - item.price;
      
      // 1. Deduct coins locally in memory
      deductCoins(item.price);
      
      // 2. Update coins in Supabase
      const { error: coinsErr } = await supabase
        .from('tourists')
        .update({ coins: newCoins })
        .eq('id', touristData.id);
      if (coinsErr) throw coinsErr;
      
      // 3. Insert purchase record in tourist_visits
      const { data: purchaseData, error: purchaseErr } = await supabase
        .from('tourist_visits')
        .insert([{
          tourist_id: touristData.id,
          attraction_id: 100 + item.id,
          visit_status: 'purchased',
          visit_date: new Date().toISOString().split('T')[0]
        }])
        .select()
        .single();
      if (purchaseErr) throw purchaseErr;
      
      // 4. Update local state
      setTouristData(prev => ({
        ...prev,
        coins: newCoins
      }));
      
      // Fetch latest purchases to sync
      const { data: updatedPurchases } = await supabase
        .from('tourist_visits')
        .select('*')
        .eq('tourist_id', touristData.id)
        .eq('visit_status', 'purchased');
      if (updatedPurchases) {
        setPurchasedCoupons(updatedPurchases);
      }
      
      // 5. Open coupon QR modal
      const couponCode = `MST-${item.id}${touristData.id}-${1000 + (purchaseData.id % 9000)}`;
      const couponWithDetails = {
        ...purchaseData,
        item,
        code: couponCode
      };
      setSelectedShopItemQr(couponWithDetails);
      alert(`Успешная покупка!\nВы приобрели: "${item.name}" за ${item.price} монет.\nКод купона доступен во вкладке "Мои купоны".`);
    } catch (err) {
      console.error("Purchase failed:", err);
      alert("Ошибка при оформлении покупки: " + err.message);
    } finally {
      setIsShopLoading(false);
    }
  };

  const handleSuccessfulCheckIn = async () => {
    if (!touristData) return alert('Пожалуйста, авторизуйтесь');
    if (!selectedPlace) return;
    
    const attractionId = selectedPlace.original_id || selectedPlace.id;
    
    try {
      // 1. Check if visit already exists
      const { data: existingVisits, error: fetchErr } = await supabase
        .from('tourist_visits')
        .select('*')
        .eq('tourist_id', touristData.id)
        .eq('attraction_id', attractionId);
        
      if (fetchErr) throw fetchErr;
      
      const hasVisited = existingVisits?.some(v => v.visit_status === 'посещено');
      if (hasVisited) {
        alert('Вы уже верифицировали визит в это место!');
        return;
      }
      
      // 2. Either update status of planned visit to 'посещено' or insert new row
      const plannedVisit = existingVisits?.find(v => v.visit_status === 'запланировано');
      
      if (plannedVisit) {
        const { error: updateErr } = await supabase
          .from('tourist_visits')
          .update({
            visit_status: 'посещено',
            visit_date: new Date().toISOString().split('T')[0]
          })
          .eq('id', plannedVisit.id);
        if (updateErr) throw updateErr;
      } else {
        const { error: insertErr } = await supabase
          .from('tourist_visits')
          .insert([{
            tourist_id: touristData.id,
            attraction_id: attractionId,
            visit_status: 'посещено',
            visit_date: new Date().toISOString().split('T')[0]
          }]);
        if (insertErr) throw insertErr;
      }
      
      // 3. Update XP & Coins
      const oldXp = touristData.experience_points || 0;
      const newXp = oldXp + 150;
      
      const oldLevel = Math.min(Math.floor(oldXp / 300) + 1, 10);
      const newLevel = Math.min(Math.floor(newXp / 300) + 1, 10);
      const leveledUp = newLevel > oldLevel;
      
      const coinReward = 100 + (leveledUp ? 50 : 0);
      const oldCoins = touristData.coins || 0;
      const newCoins = oldCoins + coinReward;
      
      // Update locally in memory
      addCoins(coinReward);
      
      // Update tourists table in Supabase
      const { error: touristUpdateErr } = await supabase
        .from('tourists')
        .update({
          experience_points: newXp,
          coins: newCoins
        })
        .eq('id', touristData.id);
        
      if (touristUpdateErr) throw touristUpdateErr;
      
      // 4. Update local state
      setTouristData(prev => ({
        ...prev,
        experience_points: newXp,
        coins: newCoins
      }));
      
      // Update visitedPlaceIds
      setVisitedPlaceIds(prev => [...prev, attractionId]);
      
      // Show success popup/alert
      if (leveledUp) {
        alert(`Поздравляем! Вы посетили ${selectedPlace.name}!\nПолучено: +150 XP, +100 монет.\n🎉 Вы повысили свой уровень! Получено дополнительно +50 монет!`);
      } else {
        alert(`Успешный чекин! Вы посетили ${selectedPlace.name}!\nПолучено: +150 XP, +100 монет.`);
      }
      
    } catch (e) {
      console.error("Check-in error:", e);
      alert('Ошибка при выполнении чекина');
    }
  };

  const handleGpsCheckIn = () => {
    if (!selectedPlace) return;
    const coords = parseGpsCoordinates(selectedPlace.location);
    if (!coords) {
      alert("Координаты места недоступны или некорректны.");
      return;
    }

    if (!navigator.geolocation) {
      alert("Геолокация не поддерживается вашим браузером. Имитируем успешный чекин...");
      handleSuccessfulCheckIn();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const userLat = position.coords.latitude;
        const userLng = position.coords.longitude;
        const distance = haversineDistance(userLat, userLng, coords.lat, coords.lng);
        
        // Допускаем погрешность в 1000 метров (1 км) для больших природных объектов
        if (distance <= 1000) {
          await handleSuccessfulCheckIn();
        } else {
          const distanceKm = (distance / 1000).toFixed(1);
          const wantSimulate = window.confirm(`Вы находитесь слишком далеко от объекта (${distanceKm} км). Для демонстрации вы можете сымитировать чекин. Начать симуляцию?`);
          if (wantSimulate) {
            await handleSuccessfulCheckIn();
          }
        }
      },
      (err) => {
        console.error("Geolocation error:", err);
        const wantSimulate = window.confirm("Не удалось получить координаты. Для демонстрации/тестирования хотите сымитировать чекин?");
        if (wantSimulate) {
          handleSuccessfulCheckIn();
        }
      },
      { enableHighAccuracy: true, timeout: 5000 }
    );
  };

  const openDetail = (place) => {
    setSelectedPlace(place);
    setView('detail');
  };

  const closeDetail = () => {
    setSelectedPlace(null);
    setView('home');
    setActiveNav('explore');
  };

  const getRoutePath = () => {
    if (!activeRoute) return null;
    const route = ROUTES.find(r => r.id === activeRoute);
    if (!route) return null;
    const points = route.points.map(pId => MAP_POINTS.find(p => p.id === pId)).filter(Boolean);
    if (points.length < 2) return null;
    return {
      d: `M ${points.map(p => `${p.x} ${p.y}`).join(' L ')}`,
      color: route.color
    };
  };

  const usesLightWrapper = view !== 'splash';

  return (
    <div className="app-container">
      <div className={clsx('mobile-wrapper', usesLightWrapper && 'mobile-wrapper--light')}>
        <AnimatePresence mode="wait">

          {/* SPLASH SCREEN */}
          {view === 'splash' && (
            <motion.div
              key="splash"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              className="splash-screen"
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 50,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'flex-end',
                alignItems: 'center',
                padding: '3rem 2rem 2.5rem 2rem',
                textAlign: 'center',
                overflow: 'hidden'
              }}
            >
              <img
                src="/zastavka.jpg"
                className="splash-bg"
                alt="Mangistau Landscape"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  zIndex: -2
                }}
              />
              <div 
                className="splash-gradient" 
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'linear-gradient(to top, rgba(10, 10, 14, 0.9) 0%, rgba(10, 10, 14, 0.2) 70%, rgba(10, 10, 14, 0.4) 100%)',
                  zIndex: -1
                }}
              />
              <div 
                style={{
                  position: 'absolute',
                  inset: 0,
                  backdropFilter: 'blur(4px)',
                  WebkitBackdropFilter: 'blur(4px)',
                  WebkitMaskImage: 'linear-gradient(to bottom, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0) 60%, rgba(0, 0, 0, 1) 100%)',
                  maskImage: 'linear-gradient(to bottom, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0) 60%, rgba(0, 0, 0, 1) 100%)',
                  zIndex: -1
                }}
              />

              <motion.div
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3, duration: 0.8 }}
                style={{ width: '100%', zIndex: 1 }}
              >
                <h1 className="splash-title" style={{
                  fontFamily: "'Outfit', sans-serif",
                  fontSize: '3.4rem',
                  fontWeight: 300,
                  color: '#ffffff',
                  marginBottom: '1rem',
                  lineHeight: 1.1,
                  letterSpacing: '-0.02em'
                }}>
                  Добро пожаловать<br />
                  <span style={{ fontWeight: 800 }}>в Мангистау</span>
                </h1>
                
                <p className="splash-subtitle" style={{
                  fontFamily: "'Inter', sans-serif",
                  fontSize: '0.95rem',
                  color: 'rgba(255, 255, 255, 0.75)',
                  margin: '0 auto 2.5rem auto',
                  fontWeight: 300,
                  maxWidth: '300px',
                  lineHeight: 1.6
                }}>
                  Исследуйте марсианские каньоны, древние святыни и побережье Каспийского моря
                </p>

                <motion.button
                  className="glass-strong"
                  onClick={() => setView('register')}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  style={{
                    width: '100%',
                    maxWidth: '280px',
                    padding: '1.1rem',
                    borderRadius: '100px',
                    border: '1px solid rgba(255, 255, 255, 0.35)',
                    background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.04) 100%)',
                    color: '#ffffff',
                    fontFamily: "'Outfit', sans-serif",
                    fontWeight: 600,
                    fontSize: '1.05rem',
                    letterSpacing: '0.04em',
                    cursor: 'pointer',
                    backdropFilter: 'blur(10px)',
                    WebkitBackdropFilter: 'blur(10px)',
                    transition: 'all 0.3s ease',
                    boxShadow: '0 8px 32px 0 rgba(0, 0, 0, 0.25), inset 0 1px 1px 0 rgba(255, 255, 255, 0.15)'
                  }}
                >
                  Начать
                </motion.button>

                <span style={{
                  fontFamily: "'Inter', sans-serif",
                  fontSize: '0.65rem',
                  color: 'rgba(255, 255, 255, 0.35)',
                  marginTop: '1.5rem',
                  display: 'block',
                  letterSpacing: '0.02em'
                }}>
                  Продолжая, вы соглашаетесь с Условиями использования
                </span>
              </motion.div>
            </motion.div>
          )}

          {/* AUTH SCREEN (Register / Login) */}
          {view === 'register' && (
            <motion.div
              key="auth"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6 }}
              className="auth-screen"
            >
              <div className="auth-bg" />
              <div className="auth-gradient" />

              <div className="auth-scroll-area">
                <motion.div 
                  className="auth-content"
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2, duration: 0.8 }}
                >
                  {/* ====== REGISTRATION FLOW ====== */}
                  {authMode === 'register' && (
                    <div className="auth-glass-card glass-strong">
                      {/* Step indicator */}
                      <div className="auth-steps">
                        {[1, 2, 3].map(s => (
                          <div key={s} className={clsx('auth-step-dot', { active: authStep === s, done: authStep > s })} />
                        ))}
                      </div>

                      {/* STEP 1: Phone + OTP */}
                      {authStep === 1 && (
                        <motion.div key="step1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
                          <div className="auth-header">
                            <h2 className="auth-title">Номер телефона</h2>
                            <p className="auth-subtitle">Мы отправим SMS с кодом подтверждения</p>
                          </div>

                          {authError && <div className="auth-error">{authError}</div>}

                          {/* Role Selector */}
                          {!otpSent && (
                            <div className="auth-role-selector">
                              {['tourist', 'guide', 'business', 'akimat'].map((r) => (
                                <button
                                  key={r}
                                  type="button"
                                  onClick={() => setSelectedRole(r)}
                                  className={clsx('auth-role-btn', selectedRole === r && 'active')}
                                >
                                  {r === 'tourist' ? 'Турист' : r === 'guide' ? 'Гид' : r === 'business' ? 'Партнер' : 'Акимат'}
                                </button>
                              ))}
                            </div>
                          )}

                          {selectedRole === 'akimat' ? (
                            <>
                              <div className="auth-input-group" style={{ marginBottom: '1.2rem' }}>
                                <input
                                  type="password"
                                  placeholder="Код доступа Акимата"
                                  className="auth-input"
                                  value={akimatPasscode}
                                  onChange={(e) => setAkimatPasscode(e.target.value)}
                                />
                                <Lock size={18} className="auth-icon" style={{ color: 'var(--accent)' }} />
                              </div>

                              <button className="btn-primary auth-btn" onClick={handleAkimatLogin} disabled={authLoading || !akimatPasscode.trim()}>
                                {authLoading ? <Loader2 size={20} className="spin" /> : 'Войти в панель'}
                              </button>
                            </>
                          ) : (
                            <>
                              {!otpSent ? (
                                <>
                                  <div className="auth-input-group">
                                    <input
                                      type="tel"
                                      name="phone_number"
                                      placeholder="+ (Код страны) Номер"
                                      className="auth-input"
                                      value={regForm.phone_number}
                                      onChange={(e) => setRegForm(prev => ({ ...prev, phone_number: e.target.value.replace(/[^\d+]/g, '') }))}
                                    />
                                    <Phone size={18} className="auth-icon" />
                                  </div>

                                  <button className="btn-primary auth-btn" onClick={handleSendOtp} disabled={authLoading || regForm.phone_number.length < 5}>
                                    {authLoading ? <Loader2 size={20} className="spin" /> : 'Получить код'}
                                  </button>
                                </>
                              ) : (
                                <>
                                  <p className="auth-otp-sent">Код отправлен на {regForm.phone_number}</p>
                                  <div className="auth-input-group">
                                    <input
                                      type="text"
                                      placeholder="Введите код из SMS"
                                      className="auth-input"
                                      maxLength={6}
                                      value={otpCode}
                                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                                    />
                                    <Lock size={18} className="auth-icon" />
                                  </div>

                                  <button className="btn-primary auth-btn" onClick={handleVerifyOtp} disabled={authLoading || otpCode.length < 4}>
                                    {authLoading ? <Loader2 size={20} className="spin" /> : 'Подтвердить'}
                                  </button>

                                  <button className="auth-resend" onClick={() => { setOtpSent(false); setOtpCode(''); setAuthError(''); }}>
                                    Отправить код повторно
                                  </button>
                                </>
                              )}
                            </>
                          )}

                          <div className="auth-footer">
                            <span>Уже есть аккаунт?</span>
                            <button className="auth-link" onClick={() => { setAuthMode('login'); resetAuth(); }}>Войти</button>
                          </div>
                        </motion.div>
                      )}

                      {/* STEP 2: Name + Location / Org info */}
                      {authStep === 2 && (
                        <motion.div key="step2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
                          <div className="auth-header">
                            <h2 className="auth-title">
                              {selectedRole === 'tourist' ? 'О себе' : selectedRole === 'guide' ? 'Профиль гида' : selectedRole === 'akimat' ? 'Акимат' : 'О компании'}
                            </h2>
                            <p className="auth-subtitle">
                              {selectedRole === 'tourist' ? 'Расскажите немного о себе' : selectedRole === 'guide' ? 'Укажите информацию гида' : selectedRole === 'akimat' ? 'Укажите данные представителя' : 'Информация о вашей компании'}
                            </p>
                          </div>

                          {authError && <div className="auth-error">{authError}</div>}

                          <div className="auth-input-group">
                            <input
                              type="text"
                              name="full_name"
                              placeholder={selectedRole === 'business' ? 'Название компании / Орга' : selectedRole === 'akimat' ? 'ФИО сотрудника' : 'ФИО'}
                              className="auth-input"
                              value={regForm.full_name}
                              onChange={handleRegChange}
                            />
                            <User size={18} className="auth-icon" />
                          </div>

                          {selectedRole === 'tourist' ? (
                            <>
                              <div className="auth-input-group auth-select-group">
                                <select name="origin_country" className="auth-input auth-select" value={regForm.origin_country} onChange={handleRegChange}>
                                  <option value="" disabled>Выберите страну...</option>
                                  <option value="Казахстан">Казахстан</option>
                                  <option value="Россия">Россия</option>
                                  <option value="Узбекистан">Узбекистан</option>
                                  <option value="Китай">Китай</option>
                                  <option value="Турция">Турция</option>
                                  <option value="Другая">Другая</option>
                                </select>
                                <Globe size={18} className="auth-icon" style={{ marginRight: '1.2rem' }} />
                                <ChevronDown size={14} className="auth-chevron" />
                              </div>

                              <div className="auth-input-group">
                                <input type="text" name="origin_city" placeholder="Город" className="auth-input" value={regForm.origin_city} onChange={handleRegChange} />
                                <MapPin size={18} className="auth-icon" />
                              </div>
                            </>
                          ) : selectedRole === 'guide' ? (
                            <div className="auth-input-group auth-select-group">
                              <select name="specialization" className="auth-input auth-select" value={regForm.specialization} onChange={handleRegChange}>
                                <option value="" disabled>Специализация гида...</option>
                                <option value="Пешие экскурсии">Пешие экскурсии</option>
                                <option value="Джип-туры">Джип-туры</option>
                                <option value="Исторические туры">Исторические туры</option>
                                <option value="Фото-туры">Фото-туры</option>
                              </select>
                              <Compass size={18} className="auth-icon" style={{ marginRight: '1.2rem' }} />
                              <ChevronDown size={14} className="auth-chevron" />
                            </div>
                          ) : selectedRole === 'business' ? (
                            <div className="auth-input-group auth-select-group">
                              <select name="specialization" className="auth-input auth-select" value={regForm.specialization} onChange={handleRegChange}>
                                <option value="" disabled>Категория бизнеса...</option>
                                <option value="Питание (Кафе/Ресторан)">Питание (Кафе/Ресторан)</option>
                                <option value="Прокат снаряжения">Прокат снаряжения</option>
                                <option value="Отели и кемпинги">Отели и кемпинги</option>
                                <option value="Сувениры и мерч">Сувениры и мерч</option>
                              </select>
                              <ShoppingBag size={18} className="auth-icon" style={{ marginRight: '1.2rem' }} />
                              <ChevronDown size={14} className="auth-chevron" />
                            </div>
                          ) : null}

                          <button 
                            className="btn-primary auth-btn" 
                            onClick={() => { 
                              setAuthError(''); 
                              if (selectedRole === 'akimat') {
                                handleFinishRegistration();
                              } else {
                                setAuthStep(3); 
                              }
                            }} 
                            disabled={!regForm.full_name.trim() || (selectedRole !== 'tourist' && selectedRole !== 'akimat' && !regForm.specialization)}
                          >
                            {selectedRole === 'akimat' ? 'Завершить' : 'Далее'}
                            <ArrowRight size={18} />
                          </button>
                        </motion.div>
                      )}

                      {/* STEP 3: Details */}
                      {authStep === 3 && (
                        <motion.div key="step3" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
                          <div className="auth-header">
                            <h2 className="auth-title">
                              {selectedRole === 'tourist' ? 'Поездка' : 'Параметры услуг'}
                            </h2>
                            <p className="auth-subtitle">
                              {selectedRole === 'tourist' ? 'Детали вашего путешествия' : 'Настройте стоимость вашего профиля'}
                            </p>
                          </div>

                          {authError && <div className="auth-error">{authError}</div>}

                          {selectedRole === 'tourist' ? (
                            <>
                              <div className="auth-input-group auth-select-group">
                                <select name="group_type" className="auth-input auth-select" value={regForm.group_type} onChange={handleRegChange}>
                                  <option value="соло">Соло</option>
                                  <option value="пара">Пара</option>
                                  <option value="семья">Семья</option>
                                </select>
                                <Users size={18} className="auth-icon" style={{ marginRight: '1.2rem' }} />
                                <ChevronDown size={14} className="auth-chevron" />
                              </div>

                              {regForm.group_type === 'семья' && (
                                <div className="auth-input-group">
                                  <input type="number" name="family_size" placeholder="Количество человек" className="auth-input" min="2" value={regForm.family_size} onChange={handleRegChange} />
                                  <Users size={18} className="auth-icon" />
                                </div>
                              )}

                              <div className="auth-input-group">
                                <input type="date" name="arrival_date" className="auth-input" value={regForm.arrival_date} onChange={handleRegChange} />
                                <CalendarDays size={18} className="auth-icon" />
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="auth-input-group">
                                <input
                                  type="number"
                                  name="service_cost"
                                  placeholder={selectedRole === 'guide' ? 'Стоимость услуг гида в тенге (₸)' : 'Цена скидки/купона в монетах'}
                                  className="auth-input"
                                  value={regForm.service_cost}
                                  onChange={handleRegChange}
                                  required
                                />
                                <span style={{ fontSize: '1.05rem', opacity: 0.65 }}>{selectedRole === 'guide' ? '₸' : '🪙'}</span>
                              </div>
                              <div className="auth-input-group">
                                <input
                                  type="tel"
                                  name="phone_number"
                                  placeholder="Контактный номер телефона"
                                  className="auth-input"
                                  value={regForm.phone_number}
                                  disabled
                                />
                                <Phone size={18} className="auth-icon" />
                              </div>
                            </>
                          )}

                          <button className="btn-primary auth-btn" onClick={handleFinishRegistration} disabled={authLoading}>
                            {authLoading ? <Loader2 size={20} className="spin" /> : 'Начать путешествие'}
                          </button>

                          <button className="auth-back-link" onClick={() => setAuthStep(2)}>
                            <ChevronLeft size={16} />
                            Назад
                          </button>
                        </motion.div>
                      )}
                    </div>
                  )}

                  {/* ====== LOGIN FLOW ====== */}
                  {authMode === 'login' && (
                    <div className="auth-glass-card glass-strong">
                      <motion.div key="login" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
                        <div className="auth-header">
                          <h2 className="auth-title">Добро пожаловать</h2>
                          <p className="auth-subtitle">Войдите по номеру телефона</p>
                        </div>

                        {authError && <div className="auth-error">{authError}</div>}

                        {!otpSent ? (
                          <>
                            <div className="auth-input-group">
                              <input
                                type="tel"
                                name="phone_number"
                                placeholder="+ (Код страны) Номер"
                                className="auth-input"
                                value={regForm.phone_number}
                                onChange={(e) => setRegForm(prev => ({ ...prev, phone_number: e.target.value.replace(/[^\d+]/g, '') }))}
                              />
                              <Phone size={18} className="auth-icon" />
                            </div>

                            <button className="btn-primary auth-btn" onClick={handleSendOtp} disabled={authLoading || regForm.phone_number.length < 5}>
                              {authLoading ? <Loader2 size={20} className="spin" /> : 'Получить код'}
                            </button>
                          </>
                        ) : (
                          <>
                            <p className="auth-otp-sent">Код отправлен на {regForm.phone_number}</p>
                            <div className="auth-input-group">
                              <input
                                type="text"
                                placeholder="Введите код из SMS"
                                className="auth-input"
                                maxLength={6}
                                value={otpCode}
                                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                              />
                              <Lock size={18} className="auth-icon" />
                            </div>

                            <button className="btn-primary auth-btn" onClick={handleVerifyOtp} disabled={authLoading || otpCode.length < 4}>
                              {authLoading ? <Loader2 size={20} className="spin" /> : 'Войти'}
                            </button>

                            <button className="auth-resend" onClick={() => { setOtpSent(false); setOtpCode(''); setAuthError(''); }}>
                              Отправить код повторно
                            </button>
                          </>
                        )}

                        <div className="auth-footer">
                          <span>Нет аккаунта?</span>
                          <button className="auth-link" onClick={() => { setAuthMode('register'); resetAuth(); }}>Создать</button>
                        </div>
                      </motion.div>
                    </div>
                  )}
                </motion.div>
              </div>
            </motion.div>
          )}

          {/* HOME SCREEN — Explore (Ref 1) */}
          {view === 'home' && (
            <motion.div
              key="home"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20, scale: 0.95 }}
              transition={{ duration: 0.5 }}
              className="home-screen explore-screen explore-screen--ref1"
              style={{ position: 'relative' }}
            >
              <div style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '450px',
                backgroundImage: 'url(/bg.jpg)',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                zIndex: 0
              }} />
              <div style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '450px',
                background: 'linear-gradient(to bottom, transparent 0%, var(--explore-bg) 95%, var(--explore-bg) 100%)',
                zIndex: 0
              }} />

              <div style={{ position: 'relative', zIndex: 1 }}>
                <header className="explore-header">
                <div className="explore-header-left">
                  <button
                    type="button"
                    className="explore-avatar-wrap"
                    onClick={() => { setActiveNav('profile'); setView('profile'); }}
                    aria-label="Профиль"
                  >
                    <img src="/caspian.png" alt="" className="explore-avatar-img" />
                  </button>
                  <div>
                    <h1 className="explore-user-name">
                      Привет, {touristData?.full_name ? touristData.full_name.split(' ')[0] : 'Путешественник'}
                    </h1>
                    <p className="explore-subline" style={{ color: '#000' }}>Давайте выберем новый маршрут</p>
                  </div>
                </div>
                <div className="explore-header-actions">
                  <button type="button" className="explore-icon-btn" aria-label="Поиск">
                    <Search size={20} />
                  </button>
                  <button
                    type="button"
                    className="explore-icon-btn"
                    onClick={() => setView('settings')}
                    aria-label="Фильтры"
                  >
                    <SlidersHorizontal size={20} />
                  </button>
                </div>
              </header>

              <h2 className="explore-headline">
                Откройте для себя<br />
                <span className="headline-highlight">идеальные</span> места
              </h2>

              <div className="explore-segment">
                {EXPLORE_CATEGORIES.map(({ id, icon: Icon, label }) => (
                  <button
                    key={id}
                    type="button"
                    className={clsx('explore-segment-tab', { active: activeCategory === id })}
                    onClick={() => setActiveCategory(id)}
                  >
                    <Icon size={16} />
                    {label}
                  </button>
                ))}
              </div>

              <div className="explore-section-header">
                <h3 className="explore-section-title">Рекомендуем</h3>
                <span className="explore-section-link">Все</span>
              </div>

              <div className="explore-rec-carousel">
                {filteredPlaces.map((place, idx) => (
                  <motion.article
                    key={place.id}
                    className="explore-rec-card"
                    onClick={() => openDetail(place)}
                    initial={{ opacity: 0, x: 40 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.08, duration: 0.45 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <div className="explore-rec-media">
                      <img src={place.image} className="explore-rec-img" alt={place.name} />
                      <span className="explore-rating-pill">
                        <Star size={12} color="#FBBF24" fill="#FBBF24" />
                        {place.rating}
                      </span>
                      <motion.button
                        type="button"
                        className="explore-heart-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLikedPlaceIds(prev => prev.includes(place.id) ? prev.filter(id => id !== place.id) : [...prev, place.id]);
                        }}
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.8 }}
                        animate={likedPlaceIds.includes(place.id) ? { scale: [1, 1.3, 1], rotate: [0, -10, 10, 0] } : { scale: 1, rotate: 0 }}
                        transition={{ duration: 0.4 }}
                        aria-label="В избранное"
                      >
                        <Heart 
                          size={16} 
                          fill={likedPlaceIds.includes(place.id) ? "var(--explore-nav-dark)" : "none"}
                          color={likedPlaceIds.includes(place.id) ? "var(--explore-nav-dark)" : "currentColor"}
                        />
                      </motion.button>
                    </div>
                    <div className="explore-rec-body">
                      <div className="explore-rec-info">
                        <h4 className="explore-rec-name">{place.name}</h4>
                        <p className="explore-rec-location">
                          <MapPin size={13} />
                          {place.location.split(',')[0]}
                        </p>
                      </div>
                      <span className="explore-rec-price">{place.distance}</span>
                    </div>
                  </motion.article>
                ))}
              </div>
              </div>
            </motion.div>
          )}

          {/* PROFILE SCREEN */}
          {view === 'profile' && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.5 }}
              className="profile-screen profile-screen--ref1"
            >
              <header className="explore-header">
                <div className="explore-header-left">
                  <div className="profile-avatar-static">
                    <img src="/caspian.png" alt="" className="explore-avatar-img" />
                    <span className="explore-pro-badge">Pro</span>
                  </div>
                  <div>
                    <h1 className="explore-user-name">{touristData?.full_name || 'Путешественник'}</h1>
                    <p className="explore-subline">{touristData?.phone_number || 'Мангистау Explorer'}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="explore-icon-btn"
                  onClick={() => setView('settings')}
                  aria-label="Настройки"
                >
                  <SlidersHorizontal size={20} />
                </button>
              </header>

              <div className="profile-stats-row">
                <div className="profile-stat-chip">
                  <span className="profile-stat-chip-val">{visitedPlaceIds.length}</span>
                  <span className="profile-stat-chip-lbl">Посещено</span>
                </div>
                <div className="profile-stat-chip">
                  <span className="profile-stat-chip-val">{touristData?.experience_points || 0}</span>
                  <span className="profile-stat-chip-lbl">XP</span>
                </div>
                <div className="profile-stat-chip">
                  <span className="profile-stat-chip-val">{touristData?.coins || 0}</span>
                  <span className="profile-stat-chip-lbl">Монеты</span>
                </div>
              </div>

              <div className="profile-next-card">
                <div className="profile-next-left">
                  <div className="profile-next-icon">
                    <Compass size={18} />
                  </div>
                  <div>
                    <span className="profile-next-label">Следующий объект</span>
                    <span className="profile-next-name">Шопан-Ата</span>
                  </div>
                </div>
                <button type="button" className="profile-route-btn">Маршрут</button>
              </div>

              <div className="profile-menu-section-header">
                <h3 className="explore-section-title">Аккаунт</h3>
              </div>

              <div className="profile-menu-card--ref1">
                {[
                  { icon: User, title: 'Личная информация' },
                  { icon: MapPin, title: 'История посещений' },
                  { icon: Star, title: 'Прогресс и геймификация' },
                  { icon: ShoppingBag, title: 'Магазин бонусов' }
                ].map((menu, i) => (
                  <div
                    key={i}
                    className="profile-menu-item"
                    onClick={() => {
                      if (menu.title === 'Личная информация') setView('personalInfo');
                      if (menu.title === 'История посещений') setView('visitHistory');
                      if (menu.title === 'Прогресс и геймификация') setView('gamification');
                      if (menu.title === 'Магазин бонусов') {
                        setActiveNav('shop');
                        setView('shop');
                      }
                    }}
                  >
                    <div className="profile-menu-left">
                      <span className="profile-menu-icon">
                        <menu.icon size={18} />
                      </span>
                      {menu.title}
                    </div>
                    <ChevronLeft size={20} className="profile-menu-chevron" />
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* PERSONAL INFO SCREEN */}
          {view === 'personalInfo' && (
            <motion.div
              key="personalInfo"
              initial={{ opacity: 0, x: '100%' }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: '100%' }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="personal-info-screen light-screen"
            >
              <div
                className="light-back-btn"
                onClick={() => setView('profile')}
              >
                <ChevronLeft size={24} />
              </div>

              <h1 className="page-title">Личная информация</h1>

              <div className="info-grid">
                <div className="info-card glass" style={{ gridColumn: 'span 2' }}>
                  <div className="info-icon"><User size={18} /></div>
                  <div className="info-content">
                    <span className="info-label">Имя</span>
                    <span className="info-value">{touristData?.full_name || '-'}</span>
                  </div>
                </div>

                <div className="info-card glass">
                  <div className="info-icon"><MapPin size={18} /></div>
                  <div className="info-content">
                    <span className="info-label">Страна</span>
                    <span className="info-value">{touristData?.origin_country || '-'}</span>
                  </div>
                </div>

                <div className="info-card glass">
                  <div className="info-icon"><MapPin size={18} /></div>
                  <div className="info-content">
                    <span className="info-label">Город</span>
                    <span className="info-value">{touristData?.origin_city || '-'}</span>
                  </div>
                </div>

                <div className="info-card glass" style={{ gridColumn: 'span 2' }}>
                  <div className="info-content">
                    <span className="info-label">Телефон</span>
                    <span className="info-value" style={{ fontFamily: 'Outfit', letterSpacing: '0.05em' }}>{touristData?.phone_number || '-'}</span>
                  </div>
                </div>

                <div className="info-card glass">
                  <div className="info-content">
                    <span className="info-label">Тип группы</span>
                    <span className="info-value">{touristData?.group_type || '-'}</span>
                  </div>
                </div>

                <div className="info-card glass">
                  <div className="info-content">
                    <span className="info-label">Количество</span>
                    <span className="info-value">{touristData?.family_size ? `${touristData.family_size} чел` : '1 чел'}</span>
                  </div>
                </div>

                <div className="info-card glass">
                  <div className="info-content">
                    <span className="info-label">Дата заезда</span>
                    <span className="info-value">{touristData?.arrival_date || '-'}</span>
                  </div>
                </div>

                <div className="info-card glass">
                  <div className="info-content">
                    <span className="info-label">Дней в регионе</span>
                    <span className="info-value">{touristData?.days_planned ? `${touristData.days_planned} дней` : 'Не указано'}</span>
                  </div>
                </div>

                <div className="info-card glass info-card--highlight" style={{ gridColumn: 'span 2' }}>
                  <div className="info-icon"><Heart size={16} /></div>
                  <div className="info-content" style={{ width: '100%' }}>
                    <span className="info-label">Главный интерес</span>
                    <select 
                      className="auth-input auth-select info-interest-select" 
                      value={touristData?.main_interest || ''}
                      onChange={async (e) => {
                        const newInterest = e.target.value;
                        setTouristData(prev => ({ ...prev, main_interest: newInterest }));
                        if (touristData?.id) {
                          await supabase.from('tourists').update({ main_interest: newInterest }).eq('id', touristData.id);
                        }
                      }}
                    >
                      <option value="" disabled style={{color: 'black'}}>Выберите интерес...</option>
                      <option value="Природа" style={{color: 'black'}}>Природа</option>
                      <option value="Религия и Святыни" style={{color: 'black'}}>Религия и Святыни</option>
                      <option value="Пляж и Море" style={{color: 'black'}}>Пляж и Море</option>
                      <option value="Активный отдых" style={{color: 'black'}}>Активный отдых</option>
                      <option value="Природа + Религия" style={{color: 'black'}}>Природа + Религия</option>
                      <option value="Культура и История" style={{color: 'black'}}>Культура и История</option>
                    </select>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* VISIT HISTORY SCREEN */}
          {view === 'visitHistory' && (
            <motion.div
              key="visitHistory"
              initial={{ opacity: 0, x: '100%' }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: '100%' }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="history-screen light-screen"
            >
              <div
                className="light-back-btn"
                onClick={() => setView('profile')}
              >
                <ChevronLeft size={24} />
              </div>

              <h1 className="page-title">История посещений</h1>

              <div className="history-list">
                {places.filter(p => visitedPlaceIds.includes(p.id) || likedPlaceIds.includes(p.id)).map((visit, index) => {
                  const isVisited = visitedPlaceIds.includes(visit.id);
                  return (
                  <motion.div
                    key={visit.id}
                    className="history-ticket"
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.15, ease: "easeOut" }}
                  >
                    <div className="history-ticket-img-wrapper">
                      <img src={visit.image} className="history-ticket-img" alt={visit.name} />
                    </div>
                    <div className="history-ticket-divider" />
                    <div className="history-ticket-content">
                      <h3 className="history-ticket-title">{visit.name}</h3>
                      <div className="history-ticket-date">
                        <MapPin size={12} color="var(--accent)" />
                        {isVisited ? 'Посещено' : 'Желаемое'}
                      </div>
                      <div className="history-ticket-rating">
                        {[...Array(5)].map((_, i) => (
                          <Star key={i} size={14} fill={i < Math.floor(visit.rating) ? "#FBBF24" : "transparent"} color={i < Math.floor(visit.rating) ? "#FBBF24" : "var(--text-muted)"} />
                        ))}
                        <span className="history-rating-val">{visit.rating}</span>
                      </div>
                    </div>
                  </motion.div>
                )})}
                {(visitedPlaceIds.length === 0 && likedPlaceIds.length === 0) && (
                  <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '2rem' }}>
                    Пока нет мест в истории или желаемом
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* GAMIFICATION SCREEN */}
          {view === 'gamification' && (() => {
            const levelInfo = calculateLevel(touristData?.experience_points || 0);
            const visitedIds = visitedPlaceIds; 

            return (
              <motion.div
                key="gamification"
                initial={{ opacity: 0, x: '100%' }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: '100%' }}
                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                className="personal-info-screen light-screen" // Reusing styling container
              >
                <div
                  className="light-back-btn"
                  onClick={() => setView('profile')}
                >
                  <ChevronLeft size={24} />
                </div>

                <h1 className="page-title">Геймификация</h1>

                <div className="info-card glass gamification-hero" style={{ marginBottom: '1.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                    <div>
                      <div className="gamification-muted" style={{ fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Ваш Ранг</div>
                      <div className="gamification-title" style={{ fontSize: '1.5rem', fontWeight: 800 }}>{levelInfo.title}</div>
                    </div>
                    <div className="gamification-level-badge" style={{ width: 60, height: 60, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', fontWeight: 800, border: '2px solid var(--explore-border)' }}>
                      {levelInfo.level}
                    </div>
                  </div>
                  
                  <div style={{ marginBottom: '0.5rem', display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }} className="gamification-muted">
                    <span>Опыт: {levelInfo.totalXp} XP</span>
                    {!levelInfo.isMaxLevel && <span>До ур. {levelInfo.level + 1} осталось {levelInfo.xpRemaining} XP</span>}
                  </div>
                  <div style={{ width: '100%', height: '8px', background: 'rgba(0,0,0,0.08)', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{ width: `${levelInfo.progressPercent}%`, height: '100%', background: 'var(--explore-lime)', borderRadius: '4px' }} />
                  </div>
                </div>

                <div className="info-card glass" style={{ marginBottom: '2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(251, 191, 36, 0.2)', color: '#FBBF24', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Star size={24} fill="#FBBF24" />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--explore-text-muted)' }}>Ваш баланс</div>
                      <div className="gamification-stat-title" style={{ fontSize: '1.25rem', fontWeight: 700 }}>{getBalance()} Монет</div>
                    </div>
                  </div>
                </div>

                <h2 className="explore-section-title" style={{ marginBottom: '1rem' }}>Ваши Достижения</h2>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  {Object.entries(ACHIEVEMENTS_MAP).map(([id, ach]) => {
                    const isUnlocked = visitedIds.includes(parseInt(id));
                    return (
                      <div key={id} className="info-card glass" style={{ opacity: isUnlocked ? 1 : 0.4, alignItems: 'center', textAlign: 'center', padding: '1.5rem 1rem' }}>
                        <div style={{ width: 50, height: 50, borderRadius: '25px', background: isUnlocked ? 'var(--explore-lime)' : 'var(--explore-segment-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '0.5rem' }}>
                          <Compass size={24} color={isUnlocked ? 'var(--explore-nav-dark)' : 'var(--explore-text-muted)'} />
                        </div>
                        <div className="achievement-title" style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '0.25rem' }}>{ach.title}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{ach.location}</div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            );
          })()}

          {/* SETTINGS SCREEN */}
          {view === 'settings' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0, x: '100%' }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: '100%' }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="settings-screen light-screen"
            >
              <div className="light-back-btn" onClick={() => setView('profile')}>
                <ChevronLeft size={24} />
              </div>

              <h1 className="page-title">Настройки</h1>

              <div className="settings-section">
                <h2 className="settings-section-title">Офлайн и безопасность</h2>

                <div className="settings-card glass">
                  <div className="settings-row">
                    <div className="settings-info">
                      <h3 className="settings-title">Автоматически скачивать карты</h3>
                      <p className="settings-desc">Скачивать GPS-маршруты в кэш устройства при подключении к Wi-Fi</p>
                    </div>
                    <div className="toggle active">
                      <div className="toggle-thumb" />
                    </div>
                  </div>

                  <div className="settings-divider" />

                  <div className="settings-row">
                    <div className="settings-info">
                      <h3 className="settings-title">SMS-оповещения о погоде</h3>
                      <p className="settings-desc">Получать SMS при резком изменении погоды, ветровых предупреждениях или песчаных бурях</p>
                    </div>
                    <div className="toggle active">
                      <div className="toggle-thumb" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="settings-section">
                <h2 className="settings-section-title">Личные данные и язык</h2>

                <div className="settings-card glass">
                  <div className="settings-row">
                    <div className="settings-info">
                      <h3 className="settings-title">Язык интерфейса</h3>
                      <p className="settings-desc">Выберите язык отображения карт и справочников</p>
                    </div>
                    <div className="settings-select-wrapper">
                      <select className="settings-select" defaultValue="Русский">
                        <option>Русский</option>
                        <option>Қазақша</option>
                        <option>English</option>
                      </select>
                      <ChevronLeft size={16} className="select-icon" style={{ transform: 'rotate(-90deg)' }} />
                    </div>
                  </div>

                  <div className="settings-divider" />

                  <div className="settings-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.75rem' }}>
                    <div className="settings-info" style={{ width: '100%' }}>
                      <h3 className="settings-title">Экстренный контакт</h3>
                      <p className="settings-desc">Имя и телефон близкого человека для связи в экстренных случаях</p>
                    </div>
                    <input
                      type="text"
                      className="settings-input"
                      defaultValue="Анна (жена) +7 (702) 987-65-43"
                    />
                  </div>
                </div>
              </div>

              <div className="settings-actions">
                <button className="btn-primary" style={{ width: '100%', padding: '1.25rem', borderRadius: '100px', fontSize: '1rem' }} onClick={() => setView('profile')}>Сохранить настройки</button>
                <button className="btn-outline-danger" onClick={handleLogout} style={{ width: '100%', padding: '1.25rem', borderRadius: '100px', marginTop: '1rem' }}>Выйти из профиля</button>
              </div>
            </motion.div>
          )}

          {/* GUIDE DASHBOARD SCREEN */}
          {view === 'guide_dashboard' && (
            <motion.div
              key="guide_dashboard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="shop-screen dashboard-screen light-screen"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '1.2rem',
                padding: '1.5rem',
                height: '100vh',
                overflowY: 'auto'
              }}
            >
              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                <div>
                  <h1 className="page-title" style={{ margin: 0, fontSize: '1.8rem', fontWeight: 800 }}>Панель Гида</h1>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Здравствуйте, {commercialOrg?.name || touristData?.full_name}
                  </p>
                </div>
                <button 
                  onClick={handleLogout}
                  className="glass-strong"
                  style={{
                    padding: '0.45rem 0.85rem',
                    borderRadius: '100px',
                    border: '1px solid rgba(228, 87, 46, 0.3)',
                    background: 'rgba(228, 87, 46, 0.05)',
                    color: 'var(--accent)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Выйти
                </button>
              </div>

              {/* Subtabs Selector */}
              <div style={{
                display: 'flex',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.06)',
                borderRadius: '100px',
                padding: '4px',
                width: '100%'
              }}>
                <button
                  onClick={() => setB2bTab('stats')}
                  style={{
                    flex: 1,
                    padding: '0.65rem',
                    borderRadius: '100px',
                    border: 'none',
                    background: b2bTab === 'stats' ? 'var(--accent)' : 'transparent',
                    color: b2bTab === 'stats' ? 'white' : 'var(--text-muted)',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    transition: 'all 0.3s ease'
                  }}
                >
                  Мои клиенты
                </button>
                <button
                  onClick={() => setB2bTab('settings')}
                  style={{
                    flex: 1,
                    padding: '0.65rem',
                    borderRadius: '100px',
                    border: 'none',
                    background: b2bTab === 'settings' ? 'var(--accent)' : 'transparent',
                    color: b2bTab === 'settings' ? 'white' : 'var(--text-muted)',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    transition: 'all 0.3s ease'
                  }}
                >
                  Настройки услуг
                </button>
              </div>

              {/* STATS SECTION CARD */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                <div className="glass" style={{ padding: '0.75rem', borderRadius: '14px', textAlign: 'center', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ display: 'block', fontSize: '0.58rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Всего заказов</span>
                  <span style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'Outfit' }}>{guideClients.length}</span>
                </div>
                <div className="glass" style={{ padding: '0.75rem', borderRadius: '14px', textAlign: 'center', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ display: 'block', fontSize: '0.58rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>В процессе</span>
                  <span style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'Outfit', color: '#3B82F6' }}>
                    {guideClients.filter(c => c.visit_status === 'active').length}
                  </span>
                </div>
                <div className="glass" style={{ padding: '0.75rem', borderRadius: '14px', textAlign: 'center', border: '1px solid rgba(251, 191, 36, 0.2)' }}>
                  <span style={{ display: 'block', fontSize: '0.58rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Баланс монет</span>
                  <span style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'Outfit', color: '#FBBF24' }}>
                    {touristData?.coins || 0} 🪙
                  </span>
                </div>
              </div>

              {/* Tab Contents */}
              {b2bTab === 'stats' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingBottom: '2rem' }}>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0.2rem 0' }}>Список заказов и бронирований</h3>
                  {guideClients.length === 0 ? (
                    <div className="glass" style={{ padding: '2.5rem 1.5rem', borderRadius: '16px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      <Users size={32} style={{ color: 'var(--accent)', marginBottom: '0.5rem', opacity: 0.7 }} />
                      <p style={{ margin: 0, fontSize: '0.8rem' }}>Пока никто не забронировал ваши услуги гида.</p>
                    </div>
                  ) : (
                    guideClients.map(booking => (
                      <div key={booking.id} className="glass" style={{ padding: '1rem', borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '0.75rem', border: '1px solid rgba(255,255,255,0.06)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div>
                            <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700 }}>{booking.client?.full_name}</h4>
                            <a href={`tel:${booking.client?.phone_number}`} style={{ fontSize: '0.75rem', color: 'var(--accent)', textDecoration: 'none', display: 'block', marginTop: '0.15rem' }}>
                              📞 {booking.client?.phone_number}
                            </a>
                          </div>
                          <span style={{
                            fontSize: '0.62rem',
                            fontWeight: 800,
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                            textTransform: 'uppercase',
                            background: booking.visit_status === 'booked' ? 'rgba(251, 191, 36, 0.15)' : booking.visit_status === 'active' ? 'rgba(59, 130, 246, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                            color: booking.visit_status === 'booked' ? '#FBBF24' : booking.visit_status === 'active' ? '#3B82F6' : '#10B981'
                          }}>
                            {booking.visit_status === 'booked' ? 'Ожидает' : booking.visit_status === 'active' ? 'В процессе' : 'Завершен'}
                          </span>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.02)', padding: '0.4rem 0.6rem', borderRadius: '8px' }}>
                          <span>Дата заказа: {booking.visit_date}</span>
                          <span>Тип группы: {booking.client?.group_type || 'соло'}</span>
                        </div>

                        {/* Actions */}
                        {booking.visit_status === 'booked' && (
                          <button
                            onClick={() => handleUpdateVisitStatus(booking.id, 'active')}
                            className="btn-primary"
                            style={{ padding: '0.5rem', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 700 }}
                          >
                            Начать тур
                          </button>
                        )}
                        {booking.visit_status === 'active' && (
                          <button
                            onClick={() => handleUpdateVisitStatus(booking.id, 'completed')}
                            style={{
                              background: '#10B981',
                              color: 'white',
                              border: 'none',
                              padding: '0.5rem',
                              borderRadius: '8px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            Завершить тур
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              ) : (
                // Settings Form
                <form onSubmit={handleSaveCommercialOrg} className="glass" style={{ padding: '1.25rem', borderRadius: '18px', display: 'flex', flexDirection: 'column', gap: '0.9rem', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: 0 }}>Редактирование профиля гида</h3>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>ФИО гида / Название</label>
                    <input
                      type="text"
                      className="auth-input"
                      style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.1)' }}
                      value={commercialOrg?.name || ''}
                      onChange={(e) => setCommercialOrg(prev => ({ ...prev, name: e.target.value }))}
                      required
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Специализация / Туры</label>
                    <input
                      type="text"
                      className="auth-input"
                      style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.1)' }}
                      value={commercialOrg?.specialization || ''}
                      onChange={(e) => setCommercialOrg(prev => ({ ...prev, specialization: e.target.value }))}
                      required
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Стоимость услуг (тенге, ₸)</label>
                    <input
                      type="number"
                      className="auth-input"
                      style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.1)' }}
                      value={commercialOrg?.service_cost || 0}
                      onChange={(e) => setCommercialOrg(prev => ({ ...prev, service_cost: e.target.value }))}
                      required
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Контактный телефон</label>
                    <input
                      type="tel"
                      className="auth-input"
                      style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.1)' }}
                      value={commercialOrg?.contacts || ''}
                      onChange={(e) => setCommercialOrg(prev => ({ ...prev, contacts: e.target.value }))}
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isB2bLoading}
                    className="btn-primary"
                    style={{ padding: '0.75rem', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 700, marginTop: '0.5rem' }}
                  >
                    {isB2bLoading ? 'Сохранение...' : 'Сохранить изменения'}
                  </button>
                </form>
              )}
            </motion.div>
          )}

          {/* AKIMAT DASHBOARD SCREEN */}
          {view === 'akimat_dashboard' && (() => {
            // Process statistics dynamically for Analytics view
            const totalVisits = akimatVisits.filter(v => v.visit_status === 'посещено').length;
            const totalCoins = akimatTourists.reduce((sum, t) => sum + (t.coins || 0), 0);
            
            // Exclude guides, businesses, and akimat users to count real tourists
            const realTourists = akimatTourists.filter(t => t.group_type !== 'guide' && t.group_type !== 'business' && t.phone_number !== '+70000000000');
            const totalTouristsCount = realTourists.length;
            
            const activeGuidesCount = akimatOrgs.filter(o => o.service_type === 'Guide').length;
            const activeBusinessesCount = akimatOrgs.filter(o => o.service_type !== 'Guide').length;

            // Popular attractions top-5 calculation
            const attractionVisitsMap = {};
            akimatVisits.forEach(v => {
              if (v.visit_status === 'посещено' || v.visit_status === 'checked_in') {
                attractionVisitsMap[v.attractionName] = (attractionVisitsMap[v.attractionName] || 0) + 1;
              }
            });
            const topAttractions = Object.entries(attractionVisitsMap)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 5);

            // Origin countries calculation
            const countryCountMap = {};
            realTourists.forEach(t => {
              const country = t.origin_country || 'Неизвестно';
              countryCountMap[country] = (countryCountMap[country] || 0) + 1;
            });
            const topCountries = Object.entries(countryCountMap)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 5);

            // Origin cities calculation
            const cityCountMap = {};
            realTourists.forEach(t => {
              const city = t.origin_city || 'Неизвестно';
              cityCountMap[city] = (cityCountMap[city] || 0) + 1;
            });
            const topCities = Object.entries(cityCountMap)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 5);

            // Main interests calculation
            const interestCountMap = { 'Природа': 0, 'Мистика': 0, 'Море': 0, 'Святыни': 0 };
            realTourists.forEach(t => {
              if (t.main_interest && interestCountMap[t.main_interest] !== undefined) {
                interestCountMap[t.main_interest] += 1;
              }
            });

            // Group type composition
            const groupCompositionMap = { 'соло': 0, 'пара': 0, 'семья': 0 };
            realTourists.forEach(t => {
              const gt = t.group_type || 'соло';
              if (groupCompositionMap[gt] !== undefined) {
                groupCompositionMap[gt] += 1;
              }
            });

            // Filter tourists list based on search and filters
            const filteredAkimatTourists = realTourists.filter(t => {
              const matchesSearch = t.full_name?.toLowerCase().includes(akimatSearch.toLowerCase()) || 
                                    t.phone_number?.includes(akimatSearch);
              const matchesGroup = akimatFilterRole === 'all' || t.group_type === akimatFilterRole;
              return matchesSearch && matchesGroup;
            });

            // Filter visits list based on search
            const filteredAkimatVisits = akimatVisits.filter(v => {
              return v.clientName?.toLowerCase().includes(akimatSearch.toLowerCase()) || 
                     v.attractionName?.toLowerCase().includes(akimatSearch.toLowerCase()) ||
                     v.clientPhone?.includes(akimatSearch);
            });

            // CSV Exporter for Tourists
            const exportTouristsToCsv = () => {
              const headers = ['ФИО', 'Телефон', 'Страна', 'Город', 'Тип группы', 'Баланс монет', 'Основной интерес'];
              const csvRows = [headers.join(';')];
              filteredAkimatTourists.forEach(t => {
                csvRows.push([
                  t.full_name,
                  t.phone_number,
                  t.origin_country || '',
                  t.origin_city || '',
                  t.group_type || '',
                  t.coins || 0,
                  t.main_interest || ''
                ].map(val => `"${String(val).replace(/"/g, '""')}"`).join(';'));
              });
              
              const csvString = '\uFEFF' + csvRows.join('\r\n');
              const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.setAttribute("href", url);
              link.setAttribute("download", `tourists_report_${new Date().toISOString().split('T')[0]}.csv`);
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
            };

            // CSV Exporter for Visits
            const exportVisitsToCsv = () => {
              const headers = ['ФИО туриста', 'Телефон туриста', 'Локация / Услуга', 'Дата визита', 'Статус'];
              const csvRows = [headers.join(';')];
              filteredAkimatVisits.forEach(v => {
                csvRows.push([
                  v.clientName,
                  v.clientPhone,
                  v.attractionName,
                  v.visit_date || '',
                  v.visit_status || ''
                ].map(val => `"${String(val).replace(/"/g, '""')}"`).join(';'));
              });
              
              const csvString = '\uFEFF' + csvRows.join('\r\n');
              const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.setAttribute("href", url);
              link.setAttribute("download", `visits_report_${new Date().toISOString().split('T')[0]}.csv`);
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
            };

            return (
              <motion.div
                key="akimat_dashboard"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="shop-screen dashboard-screen"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1.2rem',
                  padding: '1.5rem',
                  color: 'white',
                  height: '100vh',
                  overflowY: 'auto'
                }}
              >
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                  <div>
                    <h1 className="page-title" style={{ margin: 0, fontSize: '1.8rem', fontWeight: 800 }}>Панель Акимата</h1>
                    <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Аналитический портал Мангистауской области
                    </p>
                  </div>
                  <button 
                    onClick={handleLogout}
                    className="glass-strong"
                    style={{
                      padding: '0.45rem 0.85rem',
                      borderRadius: '100px',
                      border: '1px solid rgba(228, 87, 46, 0.3)',
                      background: 'rgba(228, 87, 46, 0.05)',
                      color: 'var(--accent)',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Выйти
                  </button>
                </div>

                {/* Subtabs Selector */}
                <div style={{
                  display: 'flex',
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  borderRadius: '100px',
                  padding: '4px',
                  width: '100%'
                }}>
                  <button
                    onClick={() => { setAkimatTab('analytics'); setAkimatSearch(''); }}
                    style={{
                      flex: 1,
                      padding: '0.65rem',
                      borderRadius: '100px',
                      border: 'none',
                      background: akimatTab === 'analytics' ? 'var(--accent)' : 'transparent',
                      color: akimatTab === 'analytics' ? 'white' : 'var(--text-muted)',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      transition: 'all 0.3s ease'
                    }}
                  >
                    Аналитика
                  </button>
                  <button
                    onClick={() => { setAkimatTab('tourists'); setAkimatSearch(''); }}
                    style={{
                      flex: 1,
                      padding: '0.65rem',
                      borderRadius: '100px',
                      border: 'none',
                      background: akimatTab === 'tourists' ? 'var(--accent)' : 'transparent',
                      color: akimatTab === 'tourists' ? 'white' : 'var(--text-muted)',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      transition: 'all 0.3s ease'
                    }}
                  >
                    Реестр туристов
                  </button>
                  <button
                    onClick={() => { setAkimatTab('visits'); setAkimatSearch(''); }}
                    style={{
                      flex: 1,
                      padding: '0.65rem',
                      borderRadius: '100px',
                      border: 'none',
                      background: akimatTab === 'visits' ? 'var(--accent)' : 'transparent',
                      color: akimatTab === 'visits' ? 'white' : 'var(--text-muted)',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      transition: 'all 0.3s ease'
                    }}
                  >
                    История визитов
                  </button>
                </div>

                {isAkimatLoading ? (
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '200px' }}>
                    <Loader2 size={36} className="spin" style={{ color: 'var(--accent)' }} />
                  </div>
                ) : (
                  <>
                    {/* ANALYTICS VIEW */}
                    {akimatTab === 'analytics' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem', paddingBottom: '3rem' }}>
                        {/* Stats Grid */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                          <div className="glass b2b-stat-card" style={{ padding: '1rem', borderRadius: '18px', border: '1px solid rgba(255,255,255,0.06)' }}>
                            <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Всего туристов</span>
                            <span style={{ fontSize: '1.8rem', fontWeight: 800, fontFamily: 'Outfit' }}>{totalTouristsCount}</span>
                          </div>
                          <div className="glass b2b-stat-card" style={{ padding: '1rem', borderRadius: '18px', border: '1px solid rgba(255,255,255,0.06)' }}>
                            <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Визитов локаций</span>
                            <span style={{ fontSize: '1.8rem', fontWeight: 800, fontFamily: 'Outfit', color: '#3B82F6' }}>{totalVisits}</span>
                          </div>
                          <div className="glass b2b-stat-card" style={{ padding: '1rem', borderRadius: '18px', border: '1px solid rgba(255,255,255,0.06)' }}>
                            <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Монет у туристов</span>
                            <span style={{ fontSize: '1.8rem', fontWeight: 800, fontFamily: 'Outfit', color: '#FBBF24' }}>{totalCoins} 🪙</span>
                          </div>
                          <div className="glass b2b-stat-card" style={{ padding: '1rem', borderRadius: '18px', border: '1px solid rgba(255,255,255,0.06)' }}>
                            <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Гидов / Партнеров</span>
                            <span style={{ fontSize: '1.8rem', fontWeight: 800, fontFamily: 'Outfit', color: '#10B981' }}>{activeGuidesCount} / {activeBusinessesCount}</span>
                          </div>
                        </div>

                        {/* Top Attractions Chart list */}
                        <div className="glass" style={{ padding: '1.25rem', borderRadius: '20px', border: '1px solid rgba(255,255,255,0.06)' }}>
                          <h3 style={{ fontSize: '0.95rem', fontWeight: 800, margin: '0 0 1rem 0' }}>Популярные локации (ТОП визитов)</h3>
                          {topAttractions.length === 0 ? (
                            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>Нет зарегистрированных визитов.</p>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                              {topAttractions.map(([name, visitsCount], i) => {
                                const maxVisits = Math.max(...topAttractions.map(a => a[1]));
                                const percent = maxVisits > 0 ? (visitsCount / maxVisits) * 100 : 0;
                                return (
                                  <div key={name} style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                                      <span style={{ fontWeight: 600 }}>{i + 1}. {name}</span>
                                      <span style={{ fontWeight: 800, color: 'var(--accent)' }}>{visitsCount} визитов</span>
                                    </div>
                                    <div style={{ height: '6px', background: 'rgba(255,255,255,0.05)', borderRadius: '10px', overflow: 'hidden' }}>
                                      <div style={{ width: `${percent}%`, height: '100%', background: 'var(--accent)', borderRadius: '10px' }} />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Geography grid charts */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                          {/* Countries */}
                          <div className="glass" style={{ padding: '1rem', borderRadius: '18px', border: '1px solid rgba(255,255,255,0.06)' }}>
                            <h4 style={{ fontSize: '0.82rem', margin: '0 0 0.85rem 0', fontWeight: 700 }}>География (Страны)</h4>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                              {topCountries.map(([country, count]) => {
                                const percent = totalTouristsCount > 0 ? Math.round((count / totalTouristsCount) * 100) : 0;
                                return (
                                  <div key={country} style={{ fontSize: '0.72rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.2rem' }}>
                                      <span>{country}</span>
                                      <span style={{ fontWeight: 700 }}>{count} ({percent}%)</span>
                                    </div>
                                    <div style={{ height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '4px', overflow: 'hidden' }}>
                                      <div style={{ width: `${percent}%`, height: '100%', background: '#3B82F6', borderRadius: '4px' }} />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                          {/* Cities */}
                          <div className="glass" style={{ padding: '1rem', borderRadius: '18px', border: '1px solid rgba(255,255,255,0.06)' }}>
                            <h4 style={{ fontSize: '0.82rem', margin: '0 0 0.85rem 0', fontWeight: 700 }}>География (Города)</h4>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                              {topCities.map(([city, count]) => {
                                const percent = totalTouristsCount > 0 ? Math.round((count / totalTouristsCount) * 100) : 0;
                                return (
                                  <div key={city} style={{ fontSize: '0.72rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.2rem' }}>
                                      <span>{city}</span>
                                      <span style={{ fontWeight: 700 }}>{count} ({percent}%)</span>
                                    </div>
                                    <div style={{ height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '4px', overflow: 'hidden' }}>
                                      <div style={{ width: `${percent}%`, height: '100%', background: '#10B981', borderRadius: '4px' }} />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* Interests and Groups */}
                        <div className="glass" style={{ padding: '1.25rem', borderRadius: '20px', border: '1px solid rgba(255,255,255,0.06)' }}>
                          <h3 style={{ fontSize: '0.95rem', fontWeight: 800, margin: '0 0 1rem 0' }}>Интересы туристов</h3>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
                            {Object.entries(interestCountMap).map(([interest, count]) => {
                              const percent = totalTouristsCount > 0 ? Math.round((count / totalTouristsCount) * 100) : 0;
                              return (
                                <div key={interest} style={{ fontSize: '0.75rem' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                                    <span>{interest}</span>
                                    <span style={{ fontWeight: 700 }}>{count} ({percent}%)</span>
                                  </div>
                                  <div style={{ height: '5px', background: 'rgba(255,255,255,0.05)', borderRadius: '5px', overflow: 'hidden' }}>
                                    <div style={{ width: `${percent}%`, height: '100%', background: '#FBBF24', borderRadius: '5px' }} />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Group Type composition */}
                        <div className="glass" style={{ padding: '1.25rem', borderRadius: '20px', border: '1px solid rgba(255,255,255,0.06)' }}>
                          <h3 style={{ fontSize: '0.95rem', fontWeight: 800, margin: '0 0 1rem 0' }}>Состав туристических групп</h3>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', textAlign: 'center' }}>
                            {Object.entries(groupCompositionMap).map(([type, count]) => {
                              const percent = totalTouristsCount > 0 ? Math.round((count / totalTouristsCount) * 100) : 0;
                              return (
                                <div key={type} className="glass-strong" style={{ padding: '0.75rem', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.04)' }}>
                                  <span style={{ textTransform: 'capitalize', fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>{type}</span>
                                  <span style={{ fontSize: '1.2rem', fontWeight: 800, display: 'block' }}>{count}</span>
                                  <span style={{ fontSize: '0.6rem', color: 'var(--accent)', fontWeight: 700 }}>{percent}%</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TOURISTS REGISTRY */}
                    {akimatTab === 'tourists' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', paddingBottom: '3rem' }}>
                        {/* Search & Export row */}
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          <div className="auth-input-group" style={{ margin: 0, flex: 1, height: '40px' }}>
                            <Search size={16} className="auth-icon" />
                            <input
                              type="text"
                              className="auth-input"
                              placeholder="Поиск по ФИО / телефону..."
                              style={{ fontSize: '0.75rem' }}
                              value={akimatSearch}
                              onChange={(e) => setAkimatSearch(e.target.value)}
                            />
                          </div>

                          <select
                            value={akimatFilterRole}
                            onChange={(e) => setAkimatFilterRole(e.target.value)}
                            style={{
                              background: 'rgba(255, 255, 255, 0.05)',
                              border: '1px solid rgba(255,255,255,0.1)',
                              color: 'white',
                              borderRadius: '10px',
                              padding: '0 0.75rem',
                              height: '40px',
                              fontSize: '0.75rem',
                              cursor: 'pointer'
                            }}
                          >
                            <option value="all" style={{ background: '#1c1c28' }}>Все группы</option>
                            <option value="соло" style={{ background: '#1c1c28' }}>Соло</option>
                            <option value="пара" style={{ background: '#1c1c28' }}>Пара</option>
                            <option value="семья" style={{ background: '#1c1c28' }}>Семья</option>
                          </select>

                          <button
                            onClick={exportTouristsToCsv}
                            className="btn-primary"
                            style={{
                              padding: '0 0.85rem',
                              borderRadius: '10px',
                              height: '40px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              cursor: 'pointer',
                              border: 'none'
                            }}
                          >
                            Экспорт CSV
                          </button>
                        </div>

                        {/* Registry Table Container */}
                        <div className="glass" style={{ borderRadius: '16px', overflowX: 'auto', border: '1px solid rgba(255,255,255,0.06)' }}>
                          <table className="akimat-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '600px' }}>
                            <thead>
                              <tr style={{ background: 'rgba(255,255,255,0.04)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                                <th className="akimat-th" style={{ padding: '0.75rem 1rem', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>ФИО</th>
                                <th className="akimat-th" style={{ padding: '0.75rem 1rem', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Телефон</th>
                                <th className="akimat-th" style={{ padding: '0.75rem 1rem', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Откуда</th>
                                <th className="akimat-th" style={{ padding: '0.75rem 1rem', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Группа</th>
                                <th className="akimat-th" style={{ padding: '0.75rem 1rem', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Монеты</th>
                                <th className="akimat-th" style={{ padding: '0.75rem 1rem', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Интерес</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredAkimatTourists.length === 0 ? (
                                <tr>
                                  <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                                    Пользователи не найдены.
                                  </td>
                                </tr>
                              ) : (
                                filteredAkimatTourists.map((t, idx) => (
                                  <tr key={t.id} className="akimat-tr" style={{ borderBottom: '1px solid rgba(255,255,255,0.03)', background: idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.005)' }}>
                                    <td className="akimat-td" style={{ padding: '0.85rem 1rem', fontSize: '0.75rem', fontWeight: 700 }}>{t.full_name}</td>
                                    <td className="akimat-td" style={{ padding: '0.85rem 1rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t.phone_number}</td>
                                    <td className="akimat-td" style={{ padding: '0.85rem 1rem', fontSize: '0.75rem' }}>{t.origin_country || '-'}{t.origin_city ? `, ${t.origin_city}` : ''}</td>
                                    <td className="akimat-td" style={{ padding: '0.85rem 1rem', fontSize: '0.75rem', textTransform: 'capitalize' }}>
                                      <span style={{
                                        fontSize: '0.65rem',
                                        fontWeight: 800,
                                        padding: '0.15rem 0.4,rem',
                                        borderRadius: '4px',
                                        background: t.group_type === 'семья' ? 'rgba(59, 130, 246, 0.12)' : t.group_type === 'пара' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(255,255,255,0.05)',
                                        color: t.group_type === 'семья' ? '#3B82F6' : t.group_type === 'пара' ? '#10B981' : 'white'
                                      }}>
                                        {t.group_type}
                                      </span>
                                    </td>
                                    <td className="akimat-td" style={{ padding: '0.85rem 1rem', fontSize: '0.75rem', fontWeight: 800, color: '#FBBF24' }}>{t.coins || 0}</td>
                                    <td className="akimat-td" style={{ padding: '0.85rem 1rem', fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 600 }}>{t.main_interest || '-'}</td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* VISIT HISTORY */}
                    {akimatTab === 'visits' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', paddingBottom: '3rem' }}>
                        {/* Search & Export row */}
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          <div className="auth-input-group" style={{ margin: 0, flex: 1, height: '40px' }}>
                            <Search size={16} className="auth-icon" />
                            <input
                              type="text"
                              className="auth-input"
                              placeholder="Поиск по туристу / локации..."
                              style={{ fontSize: '0.75rem' }}
                              value={akimatSearch}
                              onChange={(e) => setAkimatSearch(e.target.value)}
                            />
                          </div>

                          <button
                            onClick={exportVisitsToCsv}
                            className="btn-primary"
                            style={{
                              padding: '0 0.85rem',
                              borderRadius: '10px',
                              height: '40px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              cursor: 'pointer',
                              border: 'none'
                            }}
                          >
                            Экспорт CSV
                          </button>
                        </div>

                        {/* Visited Table */}
                        <div className="glass" style={{ borderRadius: '16px', overflowX: 'auto', border: '1px solid rgba(255,255,255,0.06)' }}>
                          <table className="akimat-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '600px' }}>
                            <thead>
                              <tr style={{ background: 'rgba(255,255,255,0.04)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                                <th className="akimat-th" style={{ padding: '0.75rem 1rem', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Турист</th>
                                <th className="akimat-th" style={{ padding: '0.75rem 1rem', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Телефон</th>
                                <th className="akimat-th" style={{ padding: '0.75rem 1rem', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Локация / Бонус</th>
                                <th className="akimat-th" style={{ padding: '0.75rem 1rem', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Дата визита</th>
                                <th className="akimat-th" style={{ padding: '0.75rem 1rem', fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>Статус</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredAkimatVisits.length === 0 ? (
                                <tr>
                                  <td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                                    История посещений пуста.
                                  </td>
                                </tr>
                              ) : (
                                filteredAkimatVisits.map((v, idx) => (
                                  <tr key={v.id} className="akimat-tr" style={{ borderBottom: '1px solid rgba(255,255,255,0.03)', background: idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.005)' }}>
                                    <td className="akimat-td" style={{ padding: '0.85rem 1rem', fontSize: '0.75rem', fontWeight: 700 }}>{v.clientName}</td>
                                    <td className="akimat-td" style={{ padding: '0.85rem 1rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{v.clientPhone}</td>
                                    <td className="akimat-td" style={{ padding: '0.85rem 1rem', fontSize: '0.75rem', fontWeight: 600 }}>{v.attractionName}</td>
                                    <td className="akimat-td" style={{ padding: '0.85rem 1rem', fontSize: '0.75rem' }}>{v.visit_date}</td>
                                    <td className="akimat-td" style={{ padding: '0.85rem 1rem', fontSize: '0.75rem' }}>
                                      <span style={{
                                        fontSize: '0.62rem',
                                        fontWeight: 800,
                                        padding: '0.15rem 0.45rem',
                                        borderRadius: '4px',
                                        textTransform: 'uppercase',
                                        background: v.visit_status === 'посещено' || v.visit_status === 'redeemed' || v.visit_status === 'completed' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(251, 191, 36, 0.12)',
                                        color: v.visit_status === 'посещено' || v.visit_status === 'redeemed' || v.visit_status === 'completed' ? '#10B981' : '#FBBF24'
                                      }}>
                                        {v.visit_status}
                                      </span>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </motion.div>
            );
          })()}

          {/* BUSINESS DASHBOARD SCREEN */}
          {view === 'business_dashboard' && (
            <motion.div
              key="business_dashboard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="shop-screen dashboard-screen light-screen"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '1.2rem',
                padding: '1.5rem',
                height: '100vh',
                overflowY: 'auto'
              }}
            >
              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                <div>
                  <h1 className="page-title" style={{ margin: 0, fontSize: '1.8rem', fontWeight: 800 }}>Панель Бизнеса</h1>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Здравствуйте, {commercialOrg?.name || touristData?.full_name}
                  </p>
                </div>
                <button 
                  onClick={handleLogout}
                  className="glass-strong"
                  style={{
                    padding: '0.45rem 0.85rem',
                    borderRadius: '100px',
                    border: '1px solid rgba(228, 87, 46, 0.3)',
                    background: 'rgba(228, 87, 46, 0.05)',
                    color: 'var(--accent)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Выйти
                </button>
              </div>

              {/* Subtabs Selector */}
              <div style={{
                display: 'flex',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.06)',
                borderRadius: '100px',
                padding: '4px',
                width: '100%'
              }}>
                <button
                  onClick={() => setB2bTab('stats')}
                  style={{
                    flex: 1,
                    padding: '0.65rem',
                    borderRadius: '100px',
                    border: 'none',
                    background: b2bTab === 'stats' ? 'var(--accent)' : 'transparent',
                    color: b2bTab === 'stats' ? 'white' : 'var(--text-muted)',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    transition: 'all 0.3s ease'
                  }}
                >
                  Погасить
                </button>
                <button
                  onClick={() => setB2bTab('clients')}
                  style={{
                    flex: 1,
                    padding: '0.65rem',
                    borderRadius: '100px',
                    border: 'none',
                    background: b2bTab === 'clients' ? 'var(--accent)' : 'transparent',
                    color: b2bTab === 'clients' ? 'white' : 'var(--text-muted)',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    transition: 'all 0.3s ease'
                  }}
                >
                  История купонов
                </button>
                <button
                  onClick={() => setB2bTab('settings')}
                  style={{
                    flex: 1,
                    padding: '0.65rem',
                    borderRadius: '100px',
                    border: 'none',
                    background: b2bTab === 'settings' ? 'var(--accent)' : 'transparent',
                    color: b2bTab === 'settings' ? 'white' : 'var(--text-muted)',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    transition: 'all 0.3s ease'
                  }}
                >
                  Настройки бизнеса
                </button>
              </div>

              {/* STATS SECTION CARD */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                <div className="glass" style={{ padding: '0.75rem', borderRadius: '14px', textAlign: 'center', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ display: 'block', fontSize: '0.58rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Активных</span>
                  <span style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'Outfit', color: '#FBBF24' }}>
                    {businessCoupons.filter(c => c.visit_status === 'purchased').length}
                  </span>
                </div>
                <div className="glass" style={{ padding: '0.75rem', borderRadius: '14px', textAlign: 'center', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ display: 'block', fontSize: '0.58rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Погашено</span>
                  <span style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'Outfit', color: '#10B981' }}>
                    {businessCoupons.filter(c => c.visit_status === 'redeemed').length}
                  </span>
                </div>
                <div className="glass" style={{ padding: '0.75rem', borderRadius: '14px', textAlign: 'center', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ display: 'block', fontSize: '0.58rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Общий доход</span>
                  <span style={{ fontSize: '1.15rem', fontWeight: 800, fontFamily: 'Outfit', color: '#10B981' }}>
                    {businessCoupons.filter(c => c.visit_status === 'redeemed').reduce((acc, c) => {
                      const item = SHOP_ITEMS.find(s => s.id === (c.attraction_id - 100));
                      return acc + (item?.price || 0);
                    }, 0)} 🪙
                  </span>
                </div>
              </div>

              {/* Tab Contents */}
              {b2bTab === 'stats' ? (
                // Redeem coupon view
                <div className="glass" style={{ padding: '1.5rem 1.25rem', borderRadius: '18px', display: 'flex', flexDirection: 'column', gap: '1rem', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: 0, textAlign: 'center' }}>Погашение промокода туриста</h3>
                  <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.4 }}>
                    Введите уникальный промокод, предъявленный клиентом (купон в формате <code>MST-X...</code>) для проверки и гашения.
                  </p>
                  
                  <div className="auth-input-group" style={{ margin: '0.5rem 0 0 0' }}>
                    <QrCode size={18} className="auth-icon" style={{ color: 'var(--accent)' }} />
                    <input
                      type="text"
                      className="auth-input"
                      placeholder="Например, MST-13-1002"
                      value={businessRedeemCode}
                      onChange={(e) => setBusinessRedeemCode(e.target.value)}
                    />
                  </div>

                  <button
                    onClick={handleRedeemCoupon}
                    disabled={isB2bLoading || !businessRedeemCode.trim()}
                    className="btn-primary"
                    style={{ padding: '0.85rem', borderRadius: '100px', fontSize: '0.9rem', fontWeight: 700 }}
                  >
                    {isB2bLoading ? 'Проверка...' : 'Погасить купон'}
                  </button>
                </div>
              ) : b2bTab === 'clients' ? (
                // Coupons list
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingBottom: '2rem' }}>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0.2rem 0' }}>Все приобретенные купоны</h3>
                  {businessCoupons.length === 0 ? (
                    <div className="glass" style={{ padding: '2.5rem 1.5rem', borderRadius: '16px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      <ShoppingBag size={32} style={{ color: 'var(--accent)', marginBottom: '0.5rem', opacity: 0.7 }} />
                      <p style={{ margin: 0, fontSize: '0.8rem' }}>Пока никто не покупал бонусы вашей категории.</p>
                    </div>
                  ) : (
                    businessCoupons.map(coupon => {
                      const item = SHOP_ITEMS.find(s => s.id === (coupon.attraction_id - 100));
                      if (!item) return null;
                      const cCode = getCouponCode(coupon);
                      
                      return (
                        <div key={coupon.id} className="glass" style={{ padding: '1rem', borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '0.65rem', border: '1px solid rgba(255,255,255,0.06)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div>
                              <h4 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 700 }}>{item.name}</h4>
                              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontFamily: 'monospace', letterSpacing: '0.02em', display: 'block', marginTop: '0.15rem' }}>
                                {cCode}
                              </span>
                            </div>
                            <span style={{
                              fontSize: '0.6rem',
                              fontWeight: 800,
                              padding: '0.15rem 0.45rem',
                              borderRadius: '4px',
                              textTransform: 'uppercase',
                              background: coupon.visit_status === 'purchased' ? 'rgba(251, 191, 36, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                              color: coupon.visit_status === 'purchased' ? '#FBBF24' : '#10B981'
                            }}>
                              {coupon.visit_status === 'purchased' ? 'Активен' : 'Погашен'}
                            </span>
                          </div>
                          
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', color: 'var(--text-muted)', borderTop: '1px solid rgba(255,255,255,0.04)', paddingTop: '0.5rem' }}>
                            <span>Клиент: {coupon.client?.full_name}</span>
                            <span style={{ color: '#FBBF24', fontWeight: 700 }}>🪙 {item.price}</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
                // Settings Form
                <form onSubmit={handleSaveCommercialOrg} className="glass" style={{ padding: '1.25rem', borderRadius: '18px', display: 'flex', flexDirection: 'column', gap: '0.9rem', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: 0 }}>Настройки профиля организации</h3>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Название организации</label>
                    <input
                      type="text"
                      className="auth-input"
                      style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.1)' }}
                      value={commercialOrg?.name || ''}
                      onChange={(e) => setCommercialOrg(prev => ({ ...prev, name: e.target.value }))}
                      required
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Категория бизнеса</label>
                    <input
                      type="text"
                      className="auth-input"
                      style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.1)' }}
                      value={commercialOrg?.specialization || ''}
                      onChange={(e) => setCommercialOrg(prev => ({ ...prev, specialization: e.target.value }))}
                      required
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Контактный телефон</label>
                    <input
                      type="tel"
                      className="auth-input"
                      style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.1)' }}
                      value={commercialOrg?.contacts || ''}
                      onChange={(e) => setCommercialOrg(prev => ({ ...prev, contacts: e.target.value }))}
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isB2bLoading}
                    className="btn-primary"
                    style={{ padding: '0.75rem', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 700, marginTop: '0.5rem' }}
                  >
                    {isB2bLoading ? 'Сохранение...' : 'Сохранить изменения'}
                  </button>
                </form>
              )}
            </motion.div>
          )}

          {/* SHOP SCREEN */}
          {view === 'shop' && (() => {
            const userCoins = touristData?.coins || 0;
            return (
              <motion.div
                key="shop"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.35 }}
                className="shop-screen light-screen"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1.2rem',
                  padding: '1.5rem',
                  height: 'calc(100vh - 80px)',
                  overflowY: 'auto'
                }}
              >
                {/* Header Section */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                  <div>
                    <h1 className="page-title" style={{ margin: 0, fontSize: '1.8rem', fontWeight: 800 }}>Магазин бонусов</h1>
                    <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Обменивайте заработанные монеты на реальные награды
                    </p>
                  </div>
                  
                  {/* Balance Display */}
                  <div className="glass shop-balance-pill" style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.5rem 0.9rem',
                    borderRadius: '100px',
                  }}>
                    <motion.div
                      animate={{ rotateY: 360 }}
                      transition={{ repeat: Infinity, duration: 3, ease: "linear" }}
                      style={{ fontSize: '1.15rem' }}
                    >
                      🪙
                    </motion.div>
                    <span style={{ fontWeight: 800, color: '#FBBF24', fontSize: '1.05rem', fontFamily: 'Outfit' }}>
                      {userCoins}
                    </span>
                  </div>
                </div>

                {/* Subtabs Selector */}
                <div className="shop-tabs" style={{
                  display: 'flex',
                  borderRadius: '100px',
                  padding: '4px',
                  width: '100%'
                }}>
                  <button
                    onClick={() => setActiveShopTab('vitrina')}
                    className={clsx('shop-tab', { active: activeShopTab === 'vitrina' })}
                    style={{
                      flex: 1,
                      padding: '0.65rem',
                      borderRadius: '100px',
                      border: 'none',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      transition: 'all 0.3s ease'
                    }}
                  >
                    Витрина
                  </button>
                  <button
                    onClick={() => setActiveShopTab('guides')}
                    className={clsx('shop-tab', { active: activeShopTab === 'guides' })}
                    style={{
                      flex: 1,
                      padding: '0.65rem',
                      borderRadius: '100px',
                      border: 'none',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      transition: 'all 0.3s ease'
                    }}
                  >
                    Гиды
                  </button>
                  <button
                    onClick={() => setActiveShopTab('coupons')}
                    className={clsx('shop-tab', { active: activeShopTab === 'coupons' })}
                    style={{
                      flex: 1,
                      padding: '0.65rem',
                      borderRadius: '100px',
                      border: 'none',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      transition: 'all 0.3s ease',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    Мои купоны
                    {purchasedCoupons.length > 0 && (
                      <span style={{
                        background: activeShopTab === 'coupons' ? 'white' : 'var(--accent)',
                        color: activeShopTab === 'coupons' ? 'var(--accent)' : 'white',
                        fontSize: '0.68rem',
                        fontWeight: 900,
                        padding: '0.05rem 0.35rem',
                        borderRadius: '100px'
                      }}>
                        {purchasedCoupons.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Tab content */}
                {activeShopTab === 'vitrina' ? (
                  // All Shop items (Vitrina)
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 1fr)',
                    gap: '0.75rem',
                    paddingBottom: '2rem'
                  }}>
                    {SHOP_ITEMS.map((item) => {
                      const canAfford = userCoins >= item.price;
                      return (
                        <div
                          key={item.id}
                          className="glass shop-card"
                          style={{
                            borderRadius: '18px',
                            border: '1px solid rgba(255, 255, 255, 0.07)',
                            padding: '0.9rem',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '0.7rem',
                            background: 'rgba(255, 255, 255, 0.015)'
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                            {/* Category and Icon */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{
                                fontSize: '0.62rem',
                                color: 'rgba(255, 255, 255, 0.4)',
                                background: 'rgba(255, 255, 255, 0.05)',
                                padding: '0.15rem 0.45rem',
                                borderRadius: '4px',
                                textTransform: 'uppercase',
                                letterSpacing: '0.03em',
                                fontWeight: 700
                              }}>
                                {item.category}
                              </span>
                              <span style={{ fontSize: '1.4rem' }}>{item.icon}</span>
                            </div>
                            
                            {/* Title & Desc */}
                            <h4 style={{ margin: 0, fontSize: '0.83rem', fontWeight: 700, lineHeight: 1.25, color: 'white' }}>{item.name}</h4>
                            <p style={{ margin: 0, fontSize: '0.68rem', color: 'var(--text-muted)', lineHeight: 1.35 }}>{item.desc}</p>
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.2rem' }}>
                            {/* Price Badge */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <span style={{ fontSize: '0.85rem' }}>🪙</span>
                              <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#FBBF24', fontFamily: 'Outfit' }}>{item.price}</span>
                            </div>
                            
                            {/* Buy Button */}
                            <button
                              disabled={!canAfford || isShopLoading}
                              onClick={() => handleBuyItem(item)}
                              style={{
                                width: '100%',
                                padding: '0.55rem',
                                borderRadius: '10px',
                                border: 'none',
                                background: canAfford ? 'var(--accent)' : 'rgba(255, 255, 255, 0.05)',
                                color: canAfford ? 'white' : 'rgba(255, 255, 255, 0.25)',
                                fontWeight: 700,
                                fontSize: '0.75rem',
                                cursor: canAfford ? 'pointer' : 'not-allowed',
                                transition: 'all 0.3s ease',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '0.3rem'
                              }}
                            >
                              {isShopLoading ? 'Покупка...' : canAfford ? 'Купить' : 'Мало монет'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : activeShopTab === 'guides' ? (
                  // Guides List subtab
                  <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem',
                    paddingBottom: '2rem'
                  }}>
                    {allGuides.length === 0 ? (
                      <div className="glass" style={{ padding: '2rem 1.5rem', borderRadius: '16px', textAlign: 'center', color: 'var(--text-muted)' }}>
                        Гид-профили пока не созданы.
                      </div>
                    ) : (
                      allGuides.map((guide) => {
                        const isAlreadyBooked = purchasedCoupons.some(p => p.attraction_id === (200 + guide.id) && (p.visit_status === 'booked' || p.visit_status === 'active'));
                        const canAfford = userCoins >= guide.service_cost;
                        
                        return (
                          <div
                            key={guide.id}
                            className="glass"
                            style={{
                              borderRadius: '18px',
                              border: '1px solid rgba(255, 255, 255, 0.07)',
                              padding: '1rem',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '0.7rem',
                              background: 'rgba(255, 255, 255, 0.015)'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                              <div>
                                <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, color: 'white' }}>{guide.name}</h4>
                                <span style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 600 }}>{guide.specialization}</span>
                              </div>
                              <span style={{ fontSize: '1.4rem' }}>🧭</span>
                            </div>
                            
                            <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                              Услуги профессионального гида по Мангистау. Контакты: {guide.contacts}
                            </p>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.3rem' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                <span style={{ fontSize: '0.9rem', color: '#10B981', fontWeight: 800 }}>₸</span>
                                <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#10B981', fontFamily: 'Outfit' }}>{guide.service_cost}</span>
                              </div>
                              
                              <button
                                disabled={isAlreadyBooked || isShopLoading}
                                onClick={() => handleBookGuide(guide)}
                                style={{
                                  padding: '0.45rem 1rem',
                                  borderRadius: '8px',
                                  border: 'none',
                                  background: isAlreadyBooked ? 'rgba(255, 255, 255, 0.05)' : 'var(--accent)',
                                  color: isAlreadyBooked ? 'rgba(255,255,255,0.3)' : 'white',
                                  fontWeight: 700,
                                  fontSize: '0.75rem',
                                  cursor: isAlreadyBooked ? 'not-allowed' : 'pointer',
                                  transition: 'all 0.3s ease'
                                }}
                              >
                                {isAlreadyBooked ? 'Забронировано' : 'Забронировать'}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : (
                  // Purchased Coupons & Bookings View
                  <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem',
                    paddingBottom: '2rem'
                  }}>
                    {purchasedCoupons.length === 0 ? (
                      <div className="glass" style={{
                        padding: '2.5rem 1.5rem',
                        borderRadius: '20px',
                        textAlign: 'center',
                        color: 'var(--text-muted)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '0.8rem',
                        marginTop: '1rem',
                        border: '1px solid rgba(255, 255, 255, 0.06)'
                      }}>
                        <div style={{ fontSize: '2.5rem' }}>🎒</div>
                        <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'white' }}>Купоны не найдены</h4>
                        <p style={{ margin: 0, fontSize: '0.72rem', lineHeight: 1.45, maxWidth: '240px' }}>
                          Вы пока не покупали купоны. Исследуйте карту Мангистау, посещайте локации, зарабатывайте монеты и покупайте бонусы!
                        </p>
                      </div>
                    ) : (
                      purchasedCoupons.map((coupon) => {
                        // Check if guide booking (attraction_id >= 200)
                        if (coupon.attraction_id >= 200) {
                          const guideId = coupon.attraction_id - 200;
                          const guide = allGuides.find(g => g.id === guideId) || { name: 'Индивидуальный гид', specialization: 'Тур по Мангистау', contacts: '' };
                          
                          return (
                            <div
                              key={coupon.id}
                              className="glass"
                              style={{
                                borderRadius: '16px',
                                border: '1px solid rgba(255, 255, 255, 0.08)',
                                background: 'rgba(255, 255, 255, 0.02)',
                                padding: '1rem',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.65rem'
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div style={{ display: 'flex', gap: '0.66rem', alignItems: 'center' }}>
                                  <span style={{ fontSize: '1.5rem' }}>🧭</span>
                                  <div>
                                    <h4 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 700, color: 'white' }}>{guide.name}</h4>
                                    <span style={{ fontSize: '0.7rem', color: 'var(--accent)' }}>{guide.specialization}</span>
                                  </div>
                                </div>
                                <span style={{
                                  fontSize: '0.6rem',
                                  fontWeight: 800,
                                  padding: '0.15rem 0.45rem',
                                  borderRadius: '4px',
                                  textTransform: 'uppercase',
                                  background: coupon.visit_status === 'booked' ? 'rgba(251, 191, 36, 0.15)' : coupon.visit_status === 'active' ? 'rgba(59, 130, 246, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                                  color: coupon.visit_status === 'booked' ? '#FBBF24' : coupon.visit_status === 'active' ? '#3B82F6' : '#10B981'
                                }}>
                                  {coupon.visit_status === 'booked' ? 'Ожидает' : coupon.visit_status === 'active' ? 'В процессе' : 'Завершен'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.68rem', color: 'var(--text-muted)', borderTop: '1px solid rgba(255,255,255,0.04)', paddingTop: '0.5rem', marginTop: '0.2rem' }}>
                                <span>Контакты гида: {guide.contacts || 'В дашборде'}</span>
                                <span>Бронь: {coupon.visit_date}</span>
                              </div>
                            </div>
                          );
                        }

                        // Shop item coupon
                        const item = SHOP_ITEMS.find(s => s.id === (coupon.attraction_id - 100));
                        if (!item) return null;
                        
                        const couponCode = getCouponCode(coupon);
                        
                        return (
                          <div
                            key={coupon.id}
                            className="glass coupon-item"
                            style={{
                              borderRadius: '16px',
                              border: '1px solid rgba(255, 255, 255, 0.08)',
                              background: 'rgba(255, 255, 255, 0.02)',
                              padding: '1rem',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '1rem',
                              position: 'relative',
                              overflow: 'hidden'
                            }}
                          >
                            {/* Left cutout for ticket effect */}
                            <div style={{ position: 'absolute', left: '-8px', top: 'calc(50% - 8px)', width: '16px', height: '16px', borderRadius: '50%', background: '#0C0C12', borderRight: '1px solid rgba(255,255,255,0.08)' }} />
                            {/* Right cutout for ticket effect */}
                            <div style={{ position: 'absolute', right: '-8px', top: 'calc(50% - 8px)', width: '16px', height: '16px', borderRadius: '50%', background: '#0C0C12', borderLeft: '1px solid rgba(255,255,255,0.08)' }} />
                            
                            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                              <span style={{ fontSize: '1.8rem', flexShrink: 0 }}>{item.icon}</span>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                                <h4 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 700, color: 'white', fontFamily: 'Outfit' }}>{item.name}</h4>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.65rem' }}>
                                  <span style={{ color: coupon.visit_status === 'redeemed' ? 'var(--text-muted)' : '#10B981', fontWeight: 700, background: coupon.visit_status === 'redeemed' ? 'rgba(255,255,255,0.05)' : 'rgba(16, 185, 129, 0.12)', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>
                                    {coupon.visit_status === 'redeemed' ? 'ПОГАШЕН' : 'АКТИВЕН'}
                                  </span>
                                  <span style={{ color: 'rgba(255,255,255,0.3)', fontFamily: 'monospace', fontSize: '0.68rem', letterSpacing: '0.02em' }}>
                                    {couponCode}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {coupon.visit_status !== 'redeemed' ? (
                              <button
                                onClick={() => setSelectedShopItemQr({ ...coupon, item, code: couponCode })}
                                style={{
                                  background: 'rgba(255, 255, 255, 0.05)',
                                  border: '1px solid rgba(255, 255, 255, 0.1)',
                                  color: 'white',
                                  borderRadius: '10px',
                                  padding: '0.45rem 0.65rem',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  transition: 'all 0.3s ease',
                                  flexShrink: 0,
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.3rem'
                                }}
                              >
                                <QrCode size={14} style={{ color: 'var(--accent)' }} />
                                QR-код
                              </button>
                            ) : (
                              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, marginRight: '0.3rem' }}>
                                Использован
                              </span>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </motion.div>
            );
          })()}

          {/* DETAIL SCREEN */}
          {view === 'detail' && selectedPlace && (
            <motion.div
              key="detail"
              initial={{ opacity: 0, y: '100%' }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: '100%' }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="detail-screen detail-screen--light"
            >
              <div
                className="light-back-btn"
                onClick={closeDetail}
              >
                <ChevronLeft size={24} />
              </div>

              <div className="detail-scroll-container">
                <div className="detail-hero">
                  <motion.img
                    src={selectedPlace.image}
                    className="detail-image"
                    initial={{ scale: 1.1 }}
                    animate={{ scale: 1 }}
                    transition={{ duration: 0.8 }}
                  />
                  <div className="detail-gradient" />
                </div>

                <div className="detail-content">
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--explore-text-secondary)', fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }} className="detail-location-tag">
                      <MapPin size={16} />
                      {selectedPlace.location}
                    </div>

                    <h1 className="detail-title">{selectedPlace.name}</h1>

                    <div className="detail-meta">
                      <div className="meta-chip glass">
                        <Star size={16} color="#FBBF24" fill="#FBBF24" />
                        {selectedPlace.rating} ({selectedPlace.reviews})
                      </div>
                      <div className="meta-chip glass">
                        <Wind size={16} color="var(--text-muted)" />
                        {selectedPlace.wind}
                      </div>
                      <div className="meta-chip glass">
                        <Sun size={16} color="#FBBF24" />
                        {selectedPlace.temp}
                      </div>
                    </div>

                    <p className="detail-desc">{selectedPlace.description}</p>

                    {/* Verification Section */}
                    {visitedPlaceIds.includes(selectedPlace.original_id || selectedPlace.id) ? (
                      <div className="glass" style={{ padding: '1.25rem', borderRadius: 'var(--radius-md)', marginBottom: '2rem', border: '1px solid rgba(16, 185, 129, 0.3)', background: 'rgba(16, 185, 129, 0.05)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#10B981', fontWeight: 600, fontSize: '0.95rem' }}>
                          <CheckCircle size={18} />
                          Место успешно посещено!
                        </div>
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.5rem', lineHeight: 1.4 }}>
                          Вы верифицировали свой визит сюда и получили +150 XP и +100 монет.
                        </p>
                      </div>
                    ) : (
                      <div className="glass" style={{ padding: '1.25rem', borderRadius: 'var(--radius-md)', marginBottom: '2rem', border: '1px solid rgba(228, 87, 46, 0.3)' }}>
                        <h3 className="detail-checkin-title" style={{ fontSize: '1.1rem', marginBottom: '0.5rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'Outfit, sans-serif' }}>
                          <Compass size={18} color="var(--explore-nav-dark)" />
                          Подтверждение визита
                        </h3>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1.25rem', lineHeight: 1.4 }}>
                          Подтвердите ваше нахождение на локации через GPS или сканирование QR-кода на месте, чтобы получить 150 XP и 100 монет!
                        </p>
                        
                        <div style={{ display: 'flex', gap: '10px' }}>
                          <button
                            onClick={handleGpsCheckIn}
                            className="detail-btn-gps"
                            style={{
                              flex: 1,
                              border: 'none',
                              padding: '0.75rem 1rem',
                              borderRadius: '100px',
                              fontSize: '0.9rem',
                              fontWeight: 600,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              cursor: 'pointer'
                            }}
                          >
                            <MapPin size={16} /> GPS Check-In
                          </button>
                          
                          <button
                            onClick={() => setIsQrModalOpen(true)}
                            className="detail-btn-secondary"
                            style={{
                              flex: 1,
                              padding: '0.75rem 1rem',
                              borderRadius: '100px',
                              fontSize: '0.9rem',
                              fontWeight: 600,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              cursor: 'pointer'
                            }}
                          >
                            <QrCode size={16} /> QR-код
                          </button>
                        </div>
                      </div>
                    )}

                    <h3 className="detail-section-title" style={{ fontSize: '1.25rem', marginBottom: '1rem' }}>Что вас ждет</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '4rem' }}>
                      {[
                        { title: 'Марсианские виды', desc: 'Уникальные фотозоны для лучших снимков' },
                        { title: 'Полное уединение', desc: 'Вдали от городской суеты и связи' }
                      ].map((feature, i) => (
                        <div key={i} className="glass" style={{ padding: '1rem', borderRadius: 'var(--radius-md)', display: 'flex', gap: '1rem', alignItems: 'center' }}>
                          <div style={{ width: 40, height: 40, borderRadius: '12px', background: 'rgba(212, 240, 91, 0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--explore-nav-dark)' }}>
                            <CheckCircle size={20} />
                          </div>
                          <div>
                            <div className="detail-feature-title" style={{ fontWeight: 600, fontSize: '0.95rem' }}>{feature.title}</div>
                            <div className="detail-feature-desc" style={{ fontSize: '0.8rem' }}>{feature.desc}</div>
                          </div>
                        </div>
                      ))}
                    </div>

                  </motion.div>
                </div>
              </div>

              <motion.div
                className="floating-action"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                style={{ display: 'flex', gap: '10px' }}
              >
                <button 
                  onClick={async () => {
                    if (!touristData) return alert('Пожалуйста, авторизуйтесь');
                    try {
                      await supabase.from('tourist_visits').insert([{
                        tourist_id: touristData.id,
                        attraction_id: selectedPlace.original_id || selectedPlace.id
                      }]);
                      alert('Место успешно запланировано!');
                    } catch(e) {
                      console.error(e);
                      alert('Уже запланировано или произошла ошибка');
                    }
                  }}
                  className="detail-btn-primary"
                  style={{
                    flex: 1,
                    border: 'none',
                    borderRadius: '100px',
                    padding: '1rem',
                    fontSize: '1rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    cursor: 'pointer'
                  }}
                >
                  <MapPin size={20} />
                  Посетить
                </button>

                <button 
                  className="detail-btn-secondary"
                  style={{
                    flex: 1,
                    borderRadius: '100px',
                    padding: '1rem',
                    fontSize: '1rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    cursor: 'pointer'
                  }}
                >
                  <Navigation size={20} />
                  Маршрут
                </button>
              </motion.div>
            </motion.div>
          )}

          {/* MAP SCREEN */}
          {view === 'map' && (() => {
            const isPlaceInActiveRoute = (place) => {
              if (!activeRoute) return false;
              const route = ROUTES.find(r => r.id === activeRoute);
              if (!route) return false;
              const dbIds = route.points.map(p => ROUTE_POINT_TO_DB_ID[p] || p);
              return dbIds.includes(place.original_id) || dbIds.includes(place.id);
            };

            const filteredMapPlaces = places.filter(place => {
              if (isPlaceInActiveRoute(place)) return true;
              const matchesCategory = activeCategory === 'Все' || place.category === activeCategory;
              const matchesSearch = place.name.toLowerCase().includes(mapSearchQuery.toLowerCase()) ||
                                    place.location.toLowerCase().includes(mapSearchQuery.toLowerCase());
              return matchesCategory && matchesSearch;
            });

            return (
              <motion.div
                key="map"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5 }}
                className="map-screen"
              >
                {/* Floating Top Controls */}
                <div className="map-top-panel">
                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                    <div className="map-search-bar glass-strong">
                      <Search size={18} color="var(--explore-text-muted)" />
                      <input
                        type="text"
                        placeholder="Поиск мест..."
                        className="map-search-input"
                        value={mapSearchQuery}
                        onChange={(e) => setMapSearchQuery(e.target.value)}
                      />
                      {mapSearchQuery && (
                        <button 
                          onClick={() => setMapSearchQuery('')} 
                          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1rem', padding: '0 4px' }}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                    <button
                      onClick={() => setIsRoutesDrawerOpen(true)}
                      className="map-routes-btn glass-strong"
                    >
                      <Compass size={18} color="var(--explore-nav-dark)" />
                      <span>Маршруты</span>
                    </button>
                    {activeRoute && (
                      <button
                        onClick={() => setIsSummaryOpen(true)}
                        className="map-routes-btn glass-strong"
                        style={{ border: '1px solid var(--explore-lime-dark)' }}
                      >
                        <Navigation size={18} color="var(--explore-nav-dark)" />
                        <span>Сводка</span>
                      </button>
                    )}
                  </div>

                  <div className="map-categories">
                    {['Все', 'Природа', 'Мистика', 'Море', 'Святыни'].map(cat => (
                      <div
                        key={cat}
                        className={clsx('category-pill glass-strong', { 'active': activeCategory === cat, 'inactive': activeCategory !== cat })}
                        onClick={() => setActiveCategory(cat)}
                        style={{ padding: '0.5rem 1.1rem', fontSize: '0.8rem', borderRadius: '100px' }}
                      >
                        {cat}
                      </div>
                    ))}
                  </div>
                </div>

                <MapContainer
                  center={[44.2, 52.0]}
                  zoom={8}
                  zoomControl={false}
                  attributionControl={false}
                  style={{ width: '100%', height: '100%', position: 'absolute', inset: 0 }}
                >
                  <TileLayer
                    url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                  />
                  
                  <MapController activeRoutePoints={activeRouteCoordinates} />
                  <MapInstanceSetter setMapInstance={setMapInstance} />

                  {filteredMapPlaces.map((place) => {
                    const coords = parseGpsCoordinates(place.location);
                    if (!coords) return null;

                    const activeRouteObj = [...ROUTES, ...customRoutes].find(r => r.id === activeRoute);
                    let routeIndex = -1;
                    if (activeRouteObj) {
                      const dbIds = activeRouteObj.points.map(p => ROUTE_POINT_TO_DB_ID[p] || p);
                      routeIndex = dbIds.findIndex(id => id === place.original_id || id === place.id);
                    }

                    const isSelected = selectedMapPoint?.id === place.id;
                    const isActiveRoutePoint = isPlaceInActiveRoute(place);

                    return (
                      <Marker
                        key={place.id}
                        position={[coords.lat, coords.lng]}
                        icon={createCustomMarkerIcon(isActiveRoutePoint, isSelected, routeIndex)}
                        eventHandlers={{
                          click: () => {
                            setSelectedMapPoint(place);
                            if (mapInstance) {
                              mapInstance.flyTo([coords.lat, coords.lng], 10, { duration: 1.2 });
                            }
                          }
                        }}
                      >
                        <Popup>
                          <div style={{ width: '240px', background: 'rgba(20, 20, 25, 0.95)', color: 'white', borderRadius: '12px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)' }}>
                            <img src={place.image} alt={place.name} style={{ width: '100%', height: '100px', objectFit: 'cover' }} />
                            <div style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, fontFamily: 'Outfit, sans-serif' }}>{place.name}</h4>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', color: '#FBBF24' }}>
                                <Star size={12} fill="#FBBF24" color="#FBBF24" />
                                <span>{place.rating} ({place.reviews})</span>
                              </div>
                              <div style={{ display: 'flex', gap: '8px', marginTop: '0.25rem' }}>
                                <button
                                  onClick={() => openDetail(place)}
                                  style={{
                                    flex: 1,
                                    background: 'var(--accent)',
                                    color: 'white',
                                    border: 'none',
                                    padding: '0.5rem',
                                    borderRadius: '6px',
                                    fontSize: '0.8rem',
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                  }}
                                >
                                  Детали
                                </button>
                              </div>
                            </div>
                          </div>
                        </Popup>
                      </Marker>
                    );
                  })}

                  {actualRouteGeometry.length > 0 && (
                    <>
                      {/* Glow background line */}
                      <Polyline
                        positions={actualRouteGeometry}
                        color={(() => {
                          const allRoutes = [...ROUTES, ...customRoutes];
                          const route = allRoutes.find(r => r.id === activeRoute);
                          return route?.color || 'var(--accent)';
                        })()}
                        weight={8}
                        opacity={0.3}
                        className="route-polyline-glow"
                      />
                      {/* Sharp main line */}
                      <Polyline
                        positions={actualRouteGeometry}
                        color={(() => {
                          const allRoutes = [...ROUTES, ...customRoutes];
                          const route = allRoutes.find(r => r.id === activeRoute);
                          return route?.color || 'var(--accent)';
                        })()}
                        weight={4}
                        opacity={0.9}
                      />
                    </>
                  )}
                </MapContainer>

                {/* Bottom Carousel of Cards */}
                {filteredMapPlaces.length === 0 ? (
                  <div className="glass-strong" style={{ position: 'absolute', bottom: '6.8rem', left: '1.5rem', right: '1.5rem', padding: '1.25rem', borderRadius: '16px', color: 'var(--text-muted)', zIndex: 999, textAlign: 'center', boxShadow: '0 10px 30px rgba(0,0,0,0.3)', pointerEvents: 'auto', background: 'rgba(20, 20, 25, 0.8)' }}>
                    Места не найдены. Попробуйте изменить фильтр или поисковый запрос.
                  </div>
                ) : (
                  <div className="map-carousel" ref={mapCarouselRef}>
                    {filteredMapPlaces.map(place => {
                      const coords = parseGpsCoordinates(place.location);
                      const isSelected = selectedMapPoint?.id === place.id;
                      
                      return (
                        <div
                          key={place.id}
                          data-place-id={place.id}
                          className={clsx('map-card glass-strong', { 'selected': isSelected })}
                          style={{ background: 'rgba(20, 20, 25, 0.7)' }}
                          onClick={() => {
                            setSelectedMapPoint(place);
                            if (coords && mapInstance) {
                              mapInstance.flyTo([coords.lat, coords.lng], 10, { duration: 1.2 });
                            }
                          }}
                        >
                          <img src={place.image} alt={place.name} className="map-card-img" />
                          <div className="map-card-info">
                            <div>
                              <h4 className="map-card-title">{place.name}</h4>
                              <div className="map-card-meta">
                                <div className="map-card-rating">
                                  <Star size={12} fill="#FBBF24" color="#FBBF24" />
                                  <span>{place.rating}</span>
                                </div>
                                <span style={{ color: 'rgba(255,255,255,0.15)' }}>•</span>
                                <span className="map-card-category">{place.category}</span>
                              </div>
                            </div>
                            <p className="map-card-desc">{place.description}</p>
                            <div className="map-card-actions">
                              <button 
                                className="map-card-btn" 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDetail(place);
                                }}
                              >
                                Подробнее
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <AnimatePresence>
                  {isRoutesDrawerOpen && (
                    <>
                      <motion.div
                        className="drawer-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setIsRoutesDrawerOpen(false)}
                        style={{ zIndex: 1001 }}
                      />
                      <motion.div
                        className="routes-drawer glass-strong"
                        initial={{ y: '100%' }}
                        animate={{ y: 0 }}
                        exit={{ y: '100%' }}
                        transition={{ type: "spring", damping: 25, stiffness: 200 }}
                        style={{ zIndex: 1002 }}
                      >
                        {/* Loading status indicator */}
                        {aiLoading && (
                          <div className="ai-loading-overlay">
                            <Loader2 size={40} className="spin" color="var(--accent)" />
                            <div className="ai-loading-status">{aiStatusMessage}</div>
                            <div className="ai-loading-subtext">Пожалуйста, подождите, искусственный интеллект прокладывает дорогу...</div>
                          </div>
                        )}

                        <div className="drawer-handle" />
                        
                        {/* Tabs */}
                        <div className="routes-tab-container">
                          <div 
                            className={clsx('routes-tab', { 'active': activeRoutesTab === 'premade' })}
                            onClick={() => setActiveRoutesTab('premade')}
                          >
                            Маршруты
                          </div>
                          <div 
                            className={clsx('routes-tab', { 'active': activeRoutesTab === 'ai' })}
                            onClick={() => setActiveRoutesTab('ai')}
                          >
                            ИИ Конструктор
                          </div>
                        </div>

                        {activeRoutesTab === 'premade' ? (
                          <>
                            <h3 className="drawer-title" style={{ fontSize: '1.1rem', marginBottom: '1rem' }}>Выберите готовый или сгенерированный путь</h3>
                            <div className="routes-list">
                              {[...ROUTES, ...customRoutes].map(route => {
                                const isCustom = route.id.startsWith('ai_');
                                return (
                                  <div
                                    key={route.id}
                                    className={clsx('route-card glass', { 'active': activeRoute === route.id })}
                                    onClick={() => {
                                      setActiveRoute(route.id);
                                      setSelectedMapPoint(null);
                                      setIsRoutesDrawerOpen(false);
                                    }}
                                  >
                                    <div className="route-icon" style={{ background: `${route.color}20`, color: route.color }}>
                                      <Compass size={20} />
                                    </div>
                                    <div className="route-info">
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <h4 className="route-title" style={{ margin: 0 }}>{route.title}</h4>
                                        {isCustom && (
                                          <span style={{ fontSize: '0.65rem', background: 'var(--accent-light)', color: 'var(--accent)', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: 600 }}>ИИ</span>
                                        )}
                                      </div>
                                      <p className="route-desc" style={{ margin: '0.2rem 0 0 0' }}>{route.desc}</p>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                      <div className="route-time">{route.time}</div>
                                      {isCustom && (
                                        <button
                                          onClick={(e) => handleDeleteCustomRoute(route.id, e)}
                                          style={{ background: 'none', border: 'none', color: 'rgba(239, 68, 68, 0.7)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }}
                                        >
                                          <Trash2 size={16} />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                            {activeRoute && (
                              <button
                                className="btn-outline-danger"
                                style={{ width: '100%', marginTop: '1rem', padding: '0.8rem', borderRadius: '12px' }}
                                onClick={() => setActiveRoute(null)}
                              >
                                Сбросить активный маршрут
                              </button>
                            )}
                          </>
                        ) : (
                          <div className="ai-form">
                            <h3 className="drawer-title" style={{ fontSize: '1.1rem', marginBottom: '0.5rem' }}>Умное планирование поездки</h3>
                            
                            <div className="ai-form-group">
                              <label className="ai-form-label">Режим планирования</label>
                              <div className="ai-mode-selector" style={{ display: 'flex', gap: '0.5rem', background: 'rgba(255, 255, 255, 0.03)', padding: '4px', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                                <button
                                  type="button"
                                  className={clsx('ai-mode-btn', { 'active': aiRouteMode === 'interests' })}
                                  onClick={() => setAiRouteMode('interests')}
                                  style={{
                                    flex: 1,
                                    background: aiRouteMode === 'interests' ? 'var(--accent)' : 'transparent',
                                    border: 'none',
                                    color: 'white',
                                    padding: '0.6rem 0.5rem',
                                    borderRadius: '10px',
                                    fontSize: '0.85rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    transition: 'all 0.2s ease'
                                  }}
                                >
                                  По интересам
                                </button>
                                <button
                                  type="button"
                                  className={clsx('ai-mode-btn', { 'active': aiRouteMode === 'manual' })}
                                  onClick={() => setAiRouteMode('manual')}
                                  style={{
                                    flex: 1,
                                    background: aiRouteMode === 'manual' ? 'var(--accent)' : 'transparent',
                                    border: 'none',
                                    color: 'white',
                                    padding: '0.6rem 0.5rem',
                                    borderRadius: '10px',
                                    fontSize: '0.85rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    transition: 'all 0.2s ease'
                                  }}
                                >
                                  Выбрать места
                                </button>
                              </div>
                            </div>

                            <div className="ai-form-group">
                              <label className="ai-form-label">Количество дней</label>
                              <select 
                                className="ai-form-select" 
                                value={aiDays} 
                                onChange={(e) => setAiDays(e.target.value)}
                                style={{ background: 'rgba(20, 20, 25, 0.4)' }}
                              >
                                <option value="1">1 день</option>
                                <option value="2">2 дня</option>
                                <option value="3">3 дня</option>
                                <option value="4">4 дня</option>
                                <option value="5">5 дней</option>
                              </select>
                            </div>

                            {aiRouteMode === 'interests' ? (
                              <div className="ai-form-group">
                                <label className="ai-form-label">Интересы (выберите несколько)</label>
                                <div className="ai-interests-grid">
                                  {['Природа', 'Мистика', 'Море', 'Святыни'].map(cat => {
                                    const isChecked = aiInterests.includes(cat);
                                    return (
                                      <div
                                        key={cat}
                                        className={clsx('ai-interest-card', { 'active': isChecked })}
                                        onClick={() => {
                                          if (isChecked) {
                                            setAiInterests(prev => prev.filter(c => c !== cat));
                                          } else {
                                            setAiInterests(prev => [...prev, cat]);
                                          }
                                        }}
                                      >
                                        <div style={{ width: '12px', height: '12px', borderRadius: '50%', border: '2px solid white', display: 'flex', alignItems: 'center', justifyContent: 'center', background: isChecked ? 'white' : 'transparent' }} />
                                        <span>{cat}</span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ) : (
                              <div className="ai-form-group">
                                <label className="ai-form-label">Выберите локации (минимум 2)</label>
                                <div className="ai-places-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: '220px', overflowY: 'auto', paddingRight: '4px' }}>
                                  {places.map(place => {
                                    const isSelected = aiSelectedPlaces.includes(place.id);
                                    return (
                                      <div
                                        key={place.id}
                                        className={clsx('ai-place-select-card glass', { 'active': isSelected })}
                                        onClick={() => {
                                          if (isSelected) {
                                            setAiSelectedPlaces(prev => prev.filter(id => id !== place.id));
                                          } else {
                                            setAiSelectedPlaces(prev => [...prev, place.id]);
                                          }
                                        }}
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '0.75rem',
                                          padding: '0.6rem 0.75rem',
                                          borderRadius: '12px',
                                          border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--glass-border)'}`,
                                          background: isSelected ? 'rgba(228, 87, 46, 0.08)' : 'rgba(255, 255, 255, 0.02)',
                                          cursor: 'pointer',
                                          transition: 'all 0.2s ease',
                                          userSelect: 'none'
                                        }}
                                      >
                                        <img src={place.image} alt={place.name} style={{ width: '38px', height: '38px', borderRadius: '8px', objectFit: 'cover' }} />
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                          <h4 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 600, color: 'white', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{place.name}</h4>
                                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{place.category}</span>
                                        </div>
                                        <div style={{
                                          width: '18px',
                                          height: '18px',
                                          borderRadius: '6px',
                                          border: `2px solid ${isSelected ? 'var(--accent)' : 'rgba(255,255,255,0.2)'}`,
                                          background: isSelected ? 'var(--accent)' : 'transparent',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          transition: 'all 0.2s ease'
                                        }}>
                                          {isSelected && <Check size={12} strokeWidth={3} color="white" />}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            <button 
                              className="btn-primary" 
                              onClick={handleGenerateAiRoute}
                              style={{ width: '100%', marginTop: '0.5rem', padding: '1rem', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                            >
                              <Compass size={18} />
                              {aiRouteMode === 'interests' ? 'Создать оптимальный ИИ-маршрут' : 'Построить оптимальный путь'}
                            </button>
                          </div>
                        )}
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>

                <AnimatePresence>
                  {isSummaryOpen && (() => {
                    const activeRouteObj = [...ROUTES, ...customRoutes].find(r => r.id === activeRoute);
                    if (!activeRouteObj) return null;

                    // Resolve place objects for every stop
                    const resolvedStops = activeRouteObj.points.map(ptId => {
                      const dbId = ROUTE_POINT_TO_DB_ID[ptId] || ptId;
                      const place = places.find(p => p.id === dbId || p.original_id === dbId || p.id === ptId);
                      return { ptId, place, info: getPlaceInfo(ptId) };
                    });

                    // ── Compute real data ────────────────────────────
                    // Total driving time and total distance along the route (including city start)
                    let totalDrivingMin = 0;
                    let totalDistanceKm = 0;
                    for (let i = 0; i < activeRouteCoordinates.length - 1; i++) {
                      const stopInfo = resolvedStops[i]?.info || {};
                      const leg = routeLegsData[i] || getFallbackLeg(activeRouteCoordinates[i], activeRouteCoordinates[i+1], stopInfo.avgSpeedKmh || 60);
                      if (leg) {
                        totalDrivingMin += leg.duration_min;
                        totalDistanceKm += leg.distance_km;
                      }
                    }

                    // Total visit time (sum of per-place optimal hours)
                    const visitHoursTotal = resolvedStops.reduce((sum, stop) => {
                      const info = stop.info;
                      const match = info.optimalHours.match(/(\d+(?:\.\d+)?)/g);
                      if (match && match.length >= 2) return sum + (parseFloat(match[0]) + parseFloat(match[1])) / 2;
                      if (match) return sum + parseFloat(match[0]);
                      return sum + 1.5;
                    }, 0);

                    // Total estimated time (driving + visits)
                    const totalEstHours = (totalDrivingMin / 60) + visitHoursTotal;
                    const totalHours = Math.floor(totalEstHours);
                    const totalMins = Math.round((totalEstHours - totalHours) * 60);
                    const totalHoursLabel = totalHours > 0
                      ? `~${totalHours} ч${totalMins > 0 ? ' ' + totalMins + ' мин' : ''}`
                      : `${totalMins} мин`;

                    // Road type aggregation
                    const hasOffRoad = resolvedStops.some(s => s.info.roadType === 'offroad');

                    return (
                      <>
                        <motion.div
                          className="drawer-overlay"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          onClick={() => setIsSummaryOpen(false)}
                          style={{ zIndex: 1010 }}
                        />
                        <motion.div
                          className="routes-drawer glass-strong"
                          initial={{ y: '100%' }}
                          animate={{ y: 0 }}
                          exit={{ y: '100%' }}
                          transition={{ type: "spring", damping: 25, stiffness: 200 }}
                          style={{
                            zIndex: 1011,
                            maxHeight: '85vh',
                            overflowY: 'auto',
                            borderTopLeftRadius: '32px',
                            borderTopRightRadius: '32px',
                            padding: '1.5rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '1.1rem',
                            color: 'white',
                            background: 'rgba(12, 12, 18, 0.97)',
                            boxShadow: '0 -10px 40px rgba(0,0,0,0.6)'
                          }}
                        >
                          <div style={{ width: '40px', height: '4px', background: 'rgba(255,255,255,0.15)', borderRadius: '2px', margin: '0 auto 0.25rem auto', cursor: 'pointer' }} onClick={() => setIsSummaryOpen(false)} />

                          {/* ── Header ── */}
                          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, fontFamily: 'Outfit, sans-serif', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: 0, paddingBottom: '0.4rem', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <Navigation size={16} style={{ color: 'var(--accent)' }} />
                              {activeRouteObj.title}
                            </span>
                            <span style={{ fontSize: '0.7rem', background: 'rgba(228, 87, 46, 0.12)', color: 'var(--accent)', padding: '0.2rem 0.55rem', borderRadius: '6px', fontWeight: 700, letterSpacing: '0.02em' }}>Сводка</span>
                          </h3>

                          {/* ── Stats Cards Row (Now only 2 boxes: Total Route and Total Time) ── */}
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.6rem' }}>
                            {[
                              { value: `${totalDistanceKm || '—'}`, unit: 'км', label: 'Общий путь', color: 'var(--accent)' },
                              { value: totalHoursLabel, unit: '', label: 'Общее время', color: '#F59E0B' },
                            ].map((card, idx) => (
                              <div key={idx} style={{ padding: '0.8rem 0.5rem', borderRadius: '14px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', textAlign: 'center' }}>
                                <span style={{ fontSize: '1.15rem', fontWeight: 800, color: card.color, fontFamily: 'Outfit', lineHeight: 1.1 }}>{card.value}{card.unit ? ` ${card.unit}` : ''}</span>
                                <span style={{ fontSize: '0.58rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: '4px', lineHeight: 1 }}>{card.label}</span>
                              </div>
                            ))}
                          </div>

                          {/* ── Road warning ── */}
                          <div style={{ background: hasOffRoad ? 'rgba(239, 68, 68, 0.07)' : 'rgba(16, 185, 129, 0.07)', border: `1px solid ${hasOffRoad ? 'rgba(239, 68, 68, 0.2)' : 'rgba(16, 185, 129, 0.2)'}`, padding: '0.7rem 0.9rem', borderRadius: '12px', fontSize: '0.78rem', color: hasOffRoad ? '#fca5a5' : '#6ee7b7', display: 'flex', gap: '0.5rem', alignItems: 'flex-start', lineHeight: 1.45 }}>
                            <span style={{ fontSize: '1rem', flexShrink: 0 }}>{hasOffRoad ? '⚠️' : '✅'}</span>
                            <span>{hasOffRoad ? 'На маршруте есть грунтовые участки — нужен внедорожник 4×4. Заправьтесь полностью перед выездом, на трассе заправок нет.' : 'Весь маршрут по асфальтированной дороге. Подойдёт любой автомобиль. Связь стабильна.'}</span>
                          </div>

                          {/* ═══════════ TIMELINE: leg-by-leg + per-stop cards ═══════════ */}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                            <h4 style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)', margin: '0 0 0.65rem 0', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>План маршрута</h4>

                            {/* Start Point: Aktau */}
                            <div style={{ display: 'flex', gap: '0.7rem', alignItems: 'flex-start' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0, width: '28px', paddingTop: '2px' }}>
                                <div style={{
                                  width: '26px', height: '26px', borderRadius: '50%',
                                  background: 'linear-gradient(135deg, #3B82F6, #1D4ED8)',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  fontSize: '0.7rem', fontWeight: 800, color: 'white',
                                  boxShadow: '0 0 12px rgba(59, 130, 246, 0.4)',
                                  fontFamily: 'Outfit'
                                }}>🏠</div>
                              </div>
                              <div style={{
                                flex: 1,
                                background: 'rgba(59, 130, 246, 0.05)',
                                border: '1px solid rgba(59, 130, 246, 0.15)',
                                borderRadius: '14px',
                                padding: '0.75rem 0.85rem',
                              }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                  <h5 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: 'white', fontFamily: 'Outfit' }}>Актау</h5>
                                  <span style={{ fontSize: '0.68rem', color: '#60A5FA', fontWeight: 700, background: 'rgba(59, 130, 246, 0.15)', padding: '0.15rem 0.45rem', borderRadius: '5px' }}>Старт маршрута</span>
                                </div>
                              </div>
                            </div>

                            {resolvedStops.map((stop, idx) => {
                              const placeName = stop.place?.name || `Точка ${idx + 1}`;
                              const info = stop.info;

                              // Leg leading TO this stop from previous point
                              const leg = routeLegsData[idx] || getFallbackLeg(activeRouteCoordinates[idx], activeRouteCoordinates[idx + 1], info.avgSpeedKmh);

                              // Average speed for this leg
                              const legAvgSpeed = leg && leg.duration_min > 0
                                ? Math.round(leg.distance_km / (leg.duration_min / 60))
                                : info.avgSpeedKmh;

                              return (
                                <React.Fragment key={idx}>
                                  {/* Connector leading TO this stop */}
                                  <div style={{
                                    display: 'flex',
                                    gap: '0.7rem',
                                    alignItems: 'stretch',
                                    minHeight: '48px',
                                  }}>
                                    {/* Vertical dashed line */}
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '28px' }}>
                                      <div style={{ flex: 1, width: '2px', background: 'repeating-linear-gradient(to bottom, rgba(255,255,255,0.12) 0px, rgba(255,255,255,0.12) 4px, transparent 4px, transparent 8px)', minHeight: '48px' }} />
                                    </div>

                                    {/* Leg info */}
                                    <div style={{
                                      flex: 1,
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.6rem',
                                      padding: '0.45rem 0.75rem',
                                      borderRadius: '10px',
                                      background: 'rgba(59, 130, 246, 0.05)',
                                      border: '1px solid rgba(59, 130, 246, 0.1)',
                                      margin: '0.3rem 0',
                                    }}>
                                      <span style={{ fontSize: '0.85rem' }}>🚗</span>
                                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                                        {leg ? (
                                          <>
                                            <span style={{ color: '#93c5fd', fontWeight: 700 }}>{leg.distance_km} км</span>
                                            <span> · </span>
                                            <span style={{ color: '#93c5fd', fontWeight: 700 }}>
                                              {leg.duration_min >= 60
                                                ? `${Math.floor(leg.duration_min / 60)} ч ${leg.duration_min % 60 > 0 ? (leg.duration_min % 60) + ' мин' : ''}`
                                                : `${leg.duration_min} мин`
                                              }
                                            </span>
                                            <span> · ≈{legAvgSpeed} км/ч</span>
                                          </>
                                        ) : (
                                          <span style={{ color: '#93c5fd' }}>Загрузка данных о дороге…</span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Stop Card */}
                                  <div style={{
                                    display: 'flex',
                                    gap: '0.7rem',
                                    alignItems: 'flex-start',
                                  }}>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0, width: '28px', paddingTop: '2px' }}>
                                      <div style={{
                                        width: '26px', height: '26px', borderRadius: '50%',
                                        background: `linear-gradient(135deg, ${activeRouteObj.color || 'var(--accent)'}, ${activeRouteObj.color || 'var(--accent)'}88)`,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        fontSize: '0.7rem', fontWeight: 800, color: 'white',
                                        boxShadow: `0 0 12px ${activeRouteObj.color || 'var(--accent)'}44`,
                                        fontFamily: 'Outfit'
                                      }}>{idx + 1}</div>
                                    </div>

                                    {/* Card content */}
                                    <div style={{
                                      flex: 1,
                                      background: 'rgba(255,255,255,0.025)',
                                      border: '1px solid rgba(255,255,255,0.06)',
                                      borderRadius: '14px',
                                      padding: '0.75rem 0.85rem',
                                    }}>
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.45rem' }}>
                                        <h5 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: 'white', fontFamily: 'Outfit' }}>{placeName}</h5>
                                        <span style={{ fontSize: '0.68rem', color: activeRouteObj.color || 'var(--accent)', fontWeight: 700, background: `${activeRouteObj.color || 'var(--accent)'}15`, padding: '0.15rem 0.45rem', borderRadius: '5px' }}>{info.optimalHours}</span>
                                      </div>

                                      {/* Info grid */}
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.75rem' }}>
                                        <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'flex-start' }}>
                                          <span style={{ flexShrink: 0, width: '14px', textAlign: 'center' }}>🕐</span>
                                          <span style={{ color: 'var(--text-muted)' }}><span style={{ color: '#a5b4fc', fontWeight: 600 }}>Лучшее время:</span> {info.bestTimeOfDay}</span>
                                        </div>
                                        {info.warnings.map((w, wi) => (
                                          <div key={wi} style={{ display: 'flex', gap: '0.35rem', alignItems: 'flex-start' }}>
                                            <span style={{ flexShrink: 0, width: '14px', textAlign: 'center', fontSize: '0.7rem' }}>⚠️</span>
                                            <span style={{ color: '#fca5a5' }}>{w}</span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  </div>
                                </React.Fragment>
                              );
                            })}
                          </div>

                          {/* ── Packing list (aggregated unique items) ── */}
                          {(() => {
                            const allItems = new Set();
                            resolvedStops.forEach(s => s.info.takeWith.forEach(item => allItems.add(item)));
                            return (
                              <div style={{ background: 'rgba(124, 58, 237, 0.05)', border: '1px solid rgba(124, 58, 237, 0.12)', borderRadius: '14px', padding: '0.75rem 0.9rem' }}>
                                <h4 style={{ fontSize: '0.75rem', color: '#a78bfa', margin: '0 0 0.5rem 0', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>🎒 Что взять с собой</h4>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                                  {[...allItems].map((item, i) => (
                                    <span key={i} style={{ fontSize: '0.72rem', background: 'rgba(167, 139, 250, 0.1)', color: '#c4b5fd', padding: '0.2rem 0.55rem', borderRadius: '6px', border: '1px solid rgba(167, 139, 250, 0.15)' }}>{item}</span>
                                  ))}
                                </div>
                              </div>
                            );
                          })()}

                          <button
                            className="btn-primary"
                            onClick={() => setIsSummaryOpen(false)}
                            style={{ width: '100%', padding: '0.85rem', borderRadius: '14px', fontWeight: 700, fontSize: '0.9rem', marginTop: '0.25rem' }}
                          >
                            Понятно, в путь! 🚀
                          </button>
                        </motion.div>
                      </>
                    );
                  })()}
                </AnimatePresence>
              </motion.div>
            );
          })()}

          {isQrModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(0, 0, 0, 0.85)',
                backdropFilter: 'blur(10px)',
                zIndex: 999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1.5rem'
              }}
            >
              <div
                className="glass-strong"
                style={{
                  width: '100%',
                  maxWidth: '360px',
                  borderRadius: 'var(--radius-lg)',
                  padding: '2rem',
                  position: 'relative',
                  border: '1px solid rgba(255,255,255,0.1)'
                }}
              >
                <button
                  onClick={() => setIsQrModalOpen(false)}
                  style={{
                    position: 'absolute',
                    top: '1.25rem',
                    right: '1.25rem',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    fontSize: '1.2rem'
                  }}
                >
                  ✕
                </button>

                <h3 style={{ fontSize: '1.25rem', fontWeight: 700, textAlign: 'center', marginBottom: '1.5rem', fontFamily: 'Outfit, sans-serif', color: 'white' }}>
                  Сканирование QR-кода
                </h3>

                {/* QR scanning box animation */}
                <div
                  style={{
                    width: '200px',
                    height: '200px',
                    margin: '0 auto 1.5rem auto',
                    borderRadius: '16px',
                    border: '2px solid var(--accent)',
                    position: 'relative',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'rgba(0,0,0,0.4)'
                  }}
                >
                  <QrCode size={100} color="rgba(255,255,255,0.1)" />
                  {/* Laser line animation */}
                  <motion.div
                    animate={{
                      y: [-100, 100]
                    }}
                    transition={{
                      repeat: Infinity,
                      duration: 2,
                      ease: 'easeInOut'
                    }}
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      height: '2px',
                      background: 'linear-gradient(to right, transparent, var(--accent), transparent)',
                      boxShadow: '0 0 10px var(--accent)'
                    }}
                  />
                </div>

                <p style={{ textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1.5rem', lineHeight: 1.5 }}>
                  Наведите камеру на QR-код на информационной табличке {selectedPlace?.name || 'объекта'} для верификации вашего визита.
                </p>

                <button
                  onClick={() => {
                    setIsQrModalOpen(false);
                    handleSuccessfulCheckIn();
                  }}
                  className="btn-primary"
                  style={{
                    width: '100%',
                    padding: '1rem',
                    borderRadius: '100px',
                    fontSize: '1.05rem',
                    fontWeight: 600
                  }}
                >
                  Сымитировать сканирование QR
                </button>
              </div>
            </motion.div>
          )}

          {selectedShopItemQr && (
            <motion.div
              key="shop-qr-modal"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="modal-overlay"
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0, 0, 0, 0.75)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 1100,
                backdropFilter: 'blur(5px)'
              }}
            >
              <motion.div
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="modal-content glass-strong"
                style={{
                  width: '90%',
                  maxWidth: '350px',
                  borderRadius: '24px',
                  padding: '1.5rem',
                  color: 'white',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1.2rem',
                  background: 'rgba(20, 20, 25, 0.96)'
                }}
              >
                <div style={{ textAlign: 'center' }}>
                  <span style={{ fontSize: '3rem', display: 'block', marginBottom: '0.25rem' }}>{selectedShopItemQr.item.icon}</span>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'white', lineHeight: 1.35 }}>{selectedShopItemQr.item.name}</h3>
                  <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>Предъявите этот QR-код партнеру для получения бонуса</p>
                </div>

                {/* Deterministic Pixel-Perfect QR Code */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(15, 12px)', gap: '1px', background: 'white', padding: '12px', borderRadius: '8px', width: 'fit-content', margin: '0.2rem auto' }}>
                  {Array.from({ length: 15 * 15 }).map((_, idx) => {
                    const couponCode = selectedShopItemQr.code;
                    const charCode = couponCode.charCodeAt(idx % couponCode.length) || 7;
                    const isBlack = (idx * charCode) % 3 === 0 || (idx % 7 === 0) || (idx < 25 && idx % 3 === 0) || (idx > 200 && idx % 2 === 0);
                    return (
                      <div key={idx} style={{ width: '12px', height: '12px', background: isBlack ? '#121214' : 'transparent' }} />
                    );
                  })}
                </div>

                <div style={{ textAlign: 'center', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '12px', padding: '0.65rem 0.5rem' }}>
                  <span style={{ display: 'block', fontSize: '0.55rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Код купона</span>
                  <span style={{ fontSize: '0.95rem', fontWeight: 800, color: 'white', fontFamily: 'monospace', letterSpacing: '0.05em' }}>{selectedShopItemQr.code}</span>
                </div>

                <button
                  onClick={() => setSelectedShopItemQr(null)}
                  className="btn-primary"
                  style={{
                    width: '100%',
                    padding: '0.85rem',
                    borderRadius: '100px',
                    fontSize: '0.95rem',
                    fontWeight: 700
                  }}
                >
                  Закрыть
                </button>
              </motion.div>
            </motion.div>
          )}

        </AnimatePresence>

        {view !== 'splash' && view !== 'detail' && view !== 'register' && view !== 'guide_dashboard' && view !== 'business_dashboard' && view !== 'akimat_dashboard' && (
          <nav className={clsx('bottom-nav', usesLightWrapper && view !== 'detail' && 'bottom-nav--explore')}>
            {[
              { id: 'explore', icon: Compass, label: 'Главная' },
              { id: 'map', icon: MapIcon, label: 'Карта' },
              { id: 'shop', icon: ShoppingBag, label: 'Магазин' },
              { id: 'profile', icon: User, label: 'Профиль' }
            ].map(item => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <div
                  key={item.id}
                  className={clsx('nav-item', { 'active': isActive })}
                  onClick={() => {
                    setActiveNav(item.id);
                    if (item.id === 'profile') setView('profile');
                    if (item.id === 'explore') setView('home');
                    if (item.id === 'map') setView('map');
                    if (item.id === 'shop') setView('shop');
                  }}
                >
                  <Icon size={20} className="nav-icon" />
                  {isActive && <span className="nav-label">{item.label}</span>}
                </div>
              )
            })}
          </nav>
        )}
      </div>
    </div>
  );
}

// Temporary icon component for CheckCircle
const CheckCircle = ({ size, color }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color }}>
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
    <polyline points="22 4 12 14.01 9 11.01"></polyline>
  </svg>
);
