// Additional map annotations. Coordinates are tied to map.jpg, not station API GPS.
export interface ExtendedPoleCoordinate { x: number; y: number; angle?: number; }
export interface ExtendedMapStation { stationId: number; name: string; poles: ExtendedPoleCoordinate[]; angle: number; }
export interface MapAreaRectangle { x: number; y: number; width: number; height: number; }
interface AreaEntry { id: string; rect: MapAreaRectangle; }
const AREAS: AreaEntry[] = [
  { id: 'street', rect: { x: 2475, y: 1075, width: 165, height: 285 } },
  { id: 'main-c', rect: { x: 1700, y: 4130, width: 360, height: 420 } },
  { id: 'research', rect: { x: 1310, y: 2500, width: 200, height: 130 } },
  { id: 'management', rect: { x: 1120, y: 3000, width: 230, height: 170 } },
  { id: 'basic', rect: { x: 2630, y: 2930, width: 160, height: 130 } },
  { id: 'liren', rect: { x: 3070, y: 3510, width: 190, height: 130 } },
  { id: 'startup', rect: { x: 3250, y: 4940, width: 100, height: 160 } },
  { id: 'maintenance', rect: { x: 3830, y: 5230, width: 130, height: 90 } },
  { id: 'logistics', rect: { x: 3020, y: 1450, width: 130, height: 180 } },
  { id: 'physics', rect: { x: 1490, y: 2340, width: 180, height: 100 } },
  { id: 'optics', rect: { x: 1790, y: 2000, width: 170, height: 100 } },
  { id: 'innovation', rect: { x: 1080, y: 3410, width: 180, height: 160 } },
  { id: 'innovation-d', rect: { x: 710, y: 4350, width: 180, height: 160 } },
 ];
// Unverified station-to-number identities intentionally use the separate area schematic.
// Physics stations 1–9: white glyph bounding-box centers measured from the original strip.
const STATIONS: ExtendedMapStation[] = [
  { stationId: 179227, name: '清水河物理学院1号充电桩', angle: 37, poles: [{ x: 1267.5 / 5560, y: 2160.5 / 6770 }, { x: 1295 / 5560, y: 2181 / 6770 }, { x: 1324 / 5560, y: 2203 / 6770 }, { x: 1354 / 5560, y: 2222.5 / 6770 }] },
  { stationId: 179524, name: '清水河物理学院2号充电桩', angle: 37, poles: [{ x: 1148.5 / 5560, y: 2071 / 6770 }, { x: 1176 / 5560, y: 2092 / 6770 }, { x: 1206 / 5560, y: 2113.5 / 6770 }, { x: 1235.5 / 5560, y: 2133.5 / 6770 }] },
  { stationId: 179510, name: '清水河物理学院3号充电桩', angle: 37, poles: [{ x: 1030 / 5560, y: 1982 / 6770 }, { x: 1057.5 / 5560, y: 2002 / 6770 }, { x: 1087 / 5560, y: 2024.5 / 6770 }, { x: 1116.5 / 5560, y: 2044 / 6770 }] },
  { stationId: 179515, name: '清水河物理学院4号充电桩', angle: 37, poles: [{ x: 912.5 / 5560, y: 1892.5 / 6770 }, { x: 940 / 5560, y: 1913 / 6770 }, { x: 969 / 5560, y: 1934.5 / 6770 }, { x: 999 / 5560, y: 1954.5 / 6770 }] },
  { stationId: 179529, name: '清水河物理学院5号充电桩', angle: 37, poles: [{ x: 793.5 / 5560, y: 1803 / 6770 }, { x: 821 / 5560, y: 1824 / 6770 }, { x: 851 / 5560, y: 1845.5 / 6770 }, { x: 880 / 5560, y: 1865 / 6770 }] },
  { stationId: 179521, name: '清水河物理学院6号充电桩', angle: 37, poles: [{ x: 675 / 5560, y: 1714 / 6770 }, { x: 702.5 / 5560, y: 1734 / 6770 }, { x: 732 / 5560, y: 1756.5 / 6770 }, { x: 761.5 / 5560, y: 1776 / 6770 }] },
  { stationId: 179223, name: '清水河物理学院7号充电桩', angle: 37, poles: [{ x: 556.5 / 5560, y: 1625.5 / 6770 }, { x: 584 / 5560, y: 1646 / 6770 }, { x: 613 / 5560, y: 1667.5 / 6770 }, { x: 643 / 5560, y: 1687.5 / 6770 }] },
  { stationId: 137064, name: '清水河物理学院8号充电桩', angle: 37, poles: [{ x: 437.5 / 5560, y: 1536 / 6770 }, { x: 465 / 5560, y: 1557 / 6770 }, { x: 495 / 5560, y: 1578.5 / 6770 }, { x: 524 / 5560, y: 1598 / 6770 }] },
  { stationId: 135606, name: '清水河物理学院9号充电桩', angle: 37, poles: [{ x: 330 / 5560, y: 1565.5 / 6770, angle: -54 }, { x: 350 / 5560, y: 1538.5 / 6770, angle: -54 }, { x: 376 / 5560, y: 1489.5 / 6770 }, { x: 405.5 / 5560, y: 1509 / 6770 }] },
  { stationId: 88945, name: '清水河校区经管学院1号充电桩', angle: 38, poles: [{ x: 1098 / 5560, y: 2715.5 / 6770 }, { x: 1125 / 5560, y: 2737 / 6770 }, { x: 1154 / 5560, y: 2759.5 / 6770 }, { x: 1183 / 5560, y: 2779.5 / 6770 }] },
  { stationId: 88936, name: '清水河校区经管学院2号充电桩', angle: 38, poles: [{ x: 981.5 / 5560, y: 2623.5 / 6770 }, { x: 1008 / 5560, y: 2645 / 6770 }, { x: 1037 / 5560, y: 2668 / 6770 }, { x: 1066 / 5560, y: 2688 / 6770 }] },
  { stationId: 88641, name: '清水河校区经管学院3号充电桩', angle: 38, poles: [{ x: 1215 / 5560, y: 2807.5 / 6770 }, { x: 1242 / 5560, y: 2829 / 6770 }, { x: 1271 / 5560, y: 2851 / 6770 }, { x: 1300 / 5560, y: 2871.5 / 6770 }] },
  { stationId: 172658, name: '清水河经管楼4号充电桩', angle: 38, poles: [{ x: 1331.5 / 5560, y: 2900 / 6770 }, { x: 1358 / 5560, y: 2921 / 6770 }, { x: 1387 / 5560, y: 2944 / 6770 }, { x: 1416.5 / 5560, y: 2963.5 / 6770 }] },
  { stationId: 172654, name: '清水河经管5号充电桩', angle: 38, poles: [{ x: 1448 / 5560, y: 2992 / 6770 }, { x: 1475 / 5560, y: 3013 / 6770 }, { x: 1504 / 5560, y: 3035.5 / 6770 }, { x: 1533 / 5560, y: 3055.5 / 6770 }] },
  { stationId: 164722, name: '清水河经管6号充电桩', angle: 38, poles: [{ x: 1565 / 5560, y: 3083.5 / 6770 }, { x: 1592 / 5560, y: 3105 / 6770 }, { x: 1621 / 5560, y: 3127.5 / 6770 }, { x: 1650 / 5560, y: 3147.5 / 6770 }] },
  { stationId: 54464, name: '清水河校区研究院大楼1号电站', angle: -54, poles: [{ x: 1623.5 / 5560, y: 2948 / 6770 }, { x: 1645 / 5560, y: 2921 / 6770 }, { x: 1667 / 5560, y: 2892 / 6770 }, { x: 1687.5 / 5560, y: 2863 / 6770 }] },
  { stationId: 58090, name: '清水河校区研究院大楼2号电站', angle: 38, poles: [{ x: 1472 / 5560, y: 2886.5 / 6770 }, { x: 1499 / 5560, y: 2908 / 6770 }, { x: 1528 / 5560, y: 2930.5 / 6770 }, { x: 1557 / 5560, y: 2950.5 / 6770 }] },
  { stationId: 135612, name: '清水河研究院大楼3号充电桩', angle: 38, poles: [{ x: 1355 / 5560, y: 2794.5 / 6770 }, { x: 1382 / 5560, y: 2816 / 6770 }, { x: 1411 / 5560, y: 2839 / 6770 }, { x: 1440 / 5560, y: 2858.5 / 6770 }] },
  { stationId: 135640, name: '清水河研究院大楼4号充电桩', angle: 38, poles: [{ x: 1238.5 / 5560, y: 2703 / 6770 }, { x: 1265 / 5560, y: 2724 / 6770 }, { x: 1294 / 5560, y: 2747 / 6770 }, { x: 1323.5 / 5560, y: 2767 / 6770 }] }
];
export class CampusMapExtended {
  static find(stationId: number): ExtendedMapStation | undefined {
    return STATIONS.find(station => station.stationId === stationId);
  }
  static area(id: string): MapAreaRectangle | undefined {
    return AREAS.find(area => area.id === id)?.rect;
  }
}
