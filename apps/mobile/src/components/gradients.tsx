import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient as SvgGradient, RadialGradient, Stop } from 'react-native-svg';

const gradients = {
  background: {
    colors: ['#0B2B55', '#144777', '#22608F'],
    locations: [0, 0.55, 1],
    end: { x: 1, y: 0.55 },
  },
  sheet: {
    colors: ['#BACDF3', '#E9EFFA', '#DCE6F8', '#B7CBF2'],
    locations: [0, 0.38, 0.68, 1],
    end: { x: 0.9, y: 1 },
  },
  action: { colors: ['#172878', '#3454B8'], locations: [0, 1], end: { x: 1, y: 1 } },
  mark: { colors: ['#F2C260', '#E2A93F'], locations: [0, 1], end: { x: 0, y: 1 } },
  glass: {
    colors: ['rgba(255,255,255,0.17)', 'rgba(255,255,255,0.05)'],
    locations: [0, 1],
    end: { x: 1, y: 1 },
  },
} as const;

/** Mengisi seluruh wadahnya dengan salah satu gradasi dari desain. */
export function Gradient({ name, radius }: { name: keyof typeof gradients; radius?: number }) {
  const { colors, locations, end } = gradients[name];
  return (
    <LinearGradient
      colors={colors}
      locations={locations}
      start={{ x: 0, y: 0 }}
      end={end}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
    />
  );
}

/** Cahaya lembut di sudut kanan atas layar. */
export function Glow() {
  return (
    <Svg width={380} height={380} pointerEvents="none" style={{ position: 'absolute', top: -150, right: -160 }}>
      <Defs>
        <RadialGradient id="glow">
          <Stop offset="0" stopColor="#8FB4F0" stopOpacity={0.33} />
          <Stop offset="1" stopColor="#8FB4F0" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={190} cy={190} rx={190} ry={190} fill="url(#glow)" />
    </Svg>
  );
}

/** Lengkung cahaya di dalam panel kaca. */
export function PanelArc() {
  return (
    <Svg width={420} height={300} pointerEvents="none" style={{ position: 'absolute', left: 90, top: 68 }}>
      <Defs>
        <SvgGradient id="arc" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.11} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.01} />
        </SvgGradient>
      </Defs>
      <Ellipse cx={210} cy={150} rx={210} ry={150} fill="url(#arc)" />
    </Svg>
  );
}
