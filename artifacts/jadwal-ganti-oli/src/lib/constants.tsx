import { ServiceType } from '../lib/storage';
import { Droplet, Settings, Settings2, Filter, Wind, Zap, Disc, Activity, Wrench } from 'lucide-react';

export const SERVICE_LABELS: Record<ServiceType, string> = {
  engine_oil: 'Oli Mesin',
  differential_oil: 'Oli Gardan',
  transmission_oil: 'Oli Transmisi',
  oil_filter: 'Filter Oli',
  air_filter: 'Filter Udara',
  spark_plugs: 'Busi',
  brake_pads: 'Kampas Rem',
  cvt_service: 'Servis CVT',
  custom: 'Custom'
};

export const ServiceIcon = ({ type, className, size = 20 }: { type: ServiceType, className?: string, size?: number }) => {
  switch (type) {
    case 'engine_oil': return <Droplet size={size} className={className} />;
    case 'differential_oil': return <Settings size={size} className={className} />;
    case 'transmission_oil': return <Settings2 size={size} className={className} />;
    case 'oil_filter': return <Filter size={size} className={className} />;
    case 'air_filter': return <Wind size={size} className={className} />;
    case 'spark_plugs': return <Zap size={size} className={className} />;
    case 'brake_pads': return <Disc size={size} className={className} />;
    case 'cvt_service': return <Activity size={size} className={className} />;
    case 'custom':
    default: return <Wrench size={size} className={className} />;
  }
};
