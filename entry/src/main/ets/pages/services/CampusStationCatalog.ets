import { http } from '@kit.NetworkKit';
import { ApiConfig } from '../ApiConfig';

export interface CampusCatalogStation {
  stationId: number;
  stationName: string;
  address: string;
  areaId: string;
  areaName: string;
  latitude?: number;
  longitude?: number;
}

interface CatalogRow {
  stationId?: number;
  stationName?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
}
interface CatalogBody {
  code: string;
  data?: CatalogPage;
}
interface CatalogPage { totalRows?: number; elecStationData?: CatalogRow[]; }
interface AreaRule { id: string; name: string; pattern: RegExp; }

// Regions are identified by the service's station names, not its often displaced GPS coordinates.
export class CampusStationCatalog {
  private static readonly areas: AreaRule[] = [
    { id: 'street', name: '商业街', pattern: /商业街/ },
    { id: 'main-c', name: '主楼C区', pattern: /主楼C区/i },
    { id: 'innovation-d', name: '创新中心D区', pattern: /创新中心D区/i },
    { id: 'innovation', name: '创新中心', pattern: /创新中心/ },
    { id: 'management', name: '经管学院', pattern: /经管/ },
    { id: 'research', name: '研究院', pattern: /研究院/ },
    { id: 'physics', name: '物理学院', pattern: /物理学院/ },
    { id: 'math', name: '数学科学学院', pattern: /数学科学学院/ },
    { id: 'optics', name: '光电学院', pattern: /光电学院/ },
    { id: 'basic', name: '基础教学楼', pattern: /基础教学楼/ },
    { id: 'research-b', name: '科研教学楼B区', pattern: /科研教学楼B区/i },
    { id: 'purple-dining', name: '紫荆餐厅', pattern: /紫荆餐厅/ },
    { id: 'bohan-three', name: '博翰三组团', pattern: /博翰三组团/ },
    { id: 'startup', name: '众创空间', pattern: /众创空间/ },
    { id: 'liren', name: '立人楼', pattern: /立人楼/ },
    { id: 'xuezhi', name: '学知苑', pattern: /学知苑/ },
    { id: 'logistics', name: '后勤服务中心', pattern: /后勤服务中心/ },
    { id: 'student-dining', name: '学子餐厅', pattern: /学子餐厅/ },
    { id: 'sunrise-dining', name: '朝阳餐厅', pattern: /朝阳餐厅/ },
    { id: 'shuofeng-ten', name: '硕丰十组团', pattern: /硕丰十组团/ },
    { id: 'shuofeng-four', name: '硕丰四组团', pattern: /硕丰四组团/ },
    { id: 'optics-institute', name: '光电所', pattern: /光电所/ },
    { id: 'maintenance', name: '绿化维修中心', pattern: /绿化维修中心/ },
    { id: 'ic', name: '集成电路与系统系', pattern: /集成电路与系统/ },
    { id: 'shuofeng-seven', name: '硕丰七组团', pattern: /硕丰七组团/ },
    { id: 'westgate', name: '西门', pattern: /西门/ }
  ];
  private static cached: CampusCatalogStation[] = [];
  private static cachedAt: number = 0;

  private static copy(station: CampusCatalogStation): CampusCatalogStation {
    return { stationId: station.stationId, stationName: station.stationName, address: station.address,
      areaId: station.areaId, areaName: station.areaName, latitude: station.latitude, longitude: station.longitude };
  }

  static classify(stationId: number, stationName: string, address: string = ''): CampusCatalogStation | null {
    if (!Number.isInteger(stationId) || stationId <= 0 || !stationName.trim()) return null;
    const name = stationName.replace(/\s/g, '');
    const place = address.replace(/\s/g, '');
    const area = CampusStationCatalog.areas.find(rule => rule.pattern.test(name));
    // Do not treat an arbitrary nearby station (or another campus) as a campus charger.
    if (/沙河校区|九里校区|成都大学/.test(name + place)) return null;
    const explicit = /(?:电子科技大学|电子科大|科大).*清水河|清水河校区/.test(name) ||
      /(?:电子科技大学|电子科大|科大).*清水河/.test(place);
    if (!explicit && !(name.startsWith('清水河') && area)) return null;
    return { stationId, stationName: stationName.trim(), address,
      areaId: area ? area.id : 'other', areaName: area ? area.name : '其他校内站点' };
  }

  static async load(force: boolean = false, shouldContinue: () => boolean = () => true,
    onProgress?: (page: number, count: number) => void): Promise<CampusCatalogStation[]> {
    if (!shouldContinue()) throw new Error('目录查询已取消');
    if (!force && CampusStationCatalog.cached.length && Date.now() - CampusStationCatalog.cachedAt < 600000) {
      return CampusStationCatalog.cached.map(station => CampusStationCatalog.copy(station));
    }
    const collected: CampusCatalogStation[] = [];
    const seen = new Set<number>();
    for (let page = 1; page <= 25; page++) {
      if (!shouldContinue()) throw new Error('目录查询已取消');
      const request = http.createHttp();
      let body: CatalogBody;
      try {
        const response = await request.request(ApiConfig.buildNearbyStationsUrl(), {
          method: http.RequestMethod.POST, header: ApiConfig.getHeaders(),
          extraData: JSON.stringify({ page, pageSize: 200, scale: 3,
            latitude: ApiConfig.DEFAULT_LATITUDE, longitude: ApiConfig.DEFAULT_LONGITUDE,
            userLatitude: ApiConfig.DEFAULT_LATITUDE, userLongitude: ApiConfig.DEFAULT_LONGITUDE }),
          connectTimeout: ApiConfig.HTTP_CONFIG.CONNECT_TIMEOUT, readTimeout: ApiConfig.HTTP_CONFIG.READ_TIMEOUT
        });
        if (response.responseCode !== 200) throw new Error('校区目录网络请求失败');
        body = JSON.parse(response.result as string) as CatalogBody;
      } finally { request.destroy(); }
      if (!shouldContinue()) throw new Error('目录查询已取消');
      if (String(body.code) !== '1' || !body.data || !Array.isArray(body.data.elecStationData)) {
        throw new Error('校区目录数据无效');
      }
      const rows = body.data.elecStationData;
      const before = seen.size;
      for (const row of rows) {
        if (!row || typeof row.stationId !== 'number' || !Number.isInteger(row.stationId) || row.stationId <= 0 || seen.has(row.stationId)) continue;
        seen.add(row.stationId);
        if (typeof row.stationName !== 'string') continue;
        const station = CampusStationCatalog.classify(row.stationId, row.stationName, typeof row.address === 'string' ? row.address : '');
        if (!station) continue;
        if (typeof row.latitude === 'number' && Number.isFinite(row.latitude) && Math.abs(row.latitude) <= 90) station.latitude = row.latitude;
        if (typeof row.longitude === 'number' && Number.isFinite(row.longitude) && Math.abs(row.longitude) <= 180) station.longitude = row.longitude;
        collected.push(station);
      }
      onProgress?.(page, collected.length);
      if (!shouldContinue()) throw new Error('目录查询已取消');
      const total = body.data.totalRows;
      const complete = rows.length === 0 || (typeof total === 'number' && total >= 0 ? seen.size >= total : rows.length < 200);
      if (complete) {
        if (!collected.length) throw new Error('未找到清水河校区站点，请重试');
        CampusStationCatalog.cached = collected;
        CampusStationCatalog.cachedAt = Date.now();
        return collected.map(station => CampusStationCatalog.copy(station));
      }
      if (seen.size === before) throw new Error('校区目录分页未推进，请重试');
    }
    throw new Error('校区目录尚未加载完整，请重试');
  }
}
