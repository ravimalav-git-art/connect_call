import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { CarModel } from '../games/carRace';

const GLASS = '#0B1722';
const TYRE = '#05080B';
const HEADLIGHT = '#FEF9C3';
const TAIL_LIGHT = '#B91C1C';

const Tyres: React.FC = () => (
  <>
    {[14, 70].map(y =>
      [0, 43].map(x => (
        <Rect key={`${x}-${y}`} x={x} y={y} width={7} height={17} rx={2.5} fill={TYRE} />
      )),
    )}
  </>
);

const Lights: React.FC = () => (
  <>
    {[7, 35].map(x => (
      <React.Fragment key={x}>
        <Rect x={x} y={4} width={8} height={4} rx={2} fill={HEADLIGHT} />
        <Rect x={x} y={93} width={8} height={3.5} rx={1.5} fill={TAIL_LIGHT} />
      </React.Fragment>
    ))}
  </>
);

const Formula: React.FC<{ model: CarModel }> = ({ model }) => (
  <>
    {[14, 68].map(y =>
      [0, 39].map(x => (
        <Rect key={`${x}-${y}`} x={x} y={y} width={11} height={20} rx={3} fill={TYRE} />
      )),
    )}
    <Rect x={8} y={23} width={34} height={2.5} fill="#475569" />
    <Rect x={8} y={77} width={34} height={2.5} fill="#475569" />
    <Rect x={4} y={3} width={42} height={7} rx={2} fill={model.accent} />
    <Path d="M22 3 H28 L31 38 L39 46 V70 L32 92 H18 L11 70 V46 L19 38 Z" fill={model.body} />
    <Rect x={20} y={40} width={10} height={19} rx={5} fill={GLASS} />
    <Circle cx={25} cy={50} r={4.5} fill={model.accent} />
    <Rect x={5} y={90} width={40} height={8} rx={2} fill={model.accent} />
  </>
);

const Cabin: React.FC<{ model: CarModel }> = ({ model }) => {
  switch (model.shape) {
    case 'sport':
      return (
        <>
          <Path d="M10 40 Q25 29 40 40 L36 52 H14 Z" fill={GLASS} />
          <Path d="M14 72 H36 L38 81 H12 Z" fill={GLASS} />
          <Rect x={4} y={88} width={42} height={5} rx={2} fill={model.accent} />
        </>
      );
    case 'suv':
      return (
        <>
          <Path d="M9 27 H41 L38 39 H12 Z" fill={GLASS} />
          <Rect x={13} y={44} width={3} height={36} rx={1.5} fill={model.accent} />
          <Rect x={34} y={44} width={3} height={36} rx={1.5} fill={model.accent} />
          <Rect x={11} y={84} width={28} height={6} rx={2} fill={GLASS} />
        </>
      );
    case 'pickup':
      return (
        <>
          <Path d="M9 26 H41 L38 37 H12 Z" fill={GLASS} />
          <Rect x={12} y={47} width={26} height={4} rx={1} fill={GLASS} />
          <Rect x={9} y={55} width={32} height={36} rx={2} fill={model.accent} />
          {[62, 70, 78].map(y => (
            <Rect key={y} x={12} y={y} width={26} height={1.5} fill={model.body} />
          ))}
        </>
      );
    case 'van':
      return (
        <>
          <Path d="M9 13 H41 L39 25 H11 Z" fill={GLASS} />
          <Rect x={10} y={31} width={30} height={58} rx={3} fill={model.accent} opacity={0.35} />
          <Rect x={24} y={31} width={2} height={58} fill={model.accent} />
        </>
      );
    default:
      return (
        <>
          <Path d="M10 34 Q25 27 40 34 L36 46 H14 Z" fill={GLASS} />
          <Path d="M14 72 H36 L39 82 H11 Z" fill={GLASS} />
        </>
      );
  }
};

const Extra: React.FC<{ model: CarModel }> = ({ model }) => {
  switch (model.extra) {
    case 'stripes':
      return (
        <>
          <Rect x={18} y={3} width={4} height={30} fill={model.accent} />
          <Rect x={28} y={3} width={4} height={30} fill={model.accent} />
          <Rect x={18} y={53} width={4} height={18} fill={model.accent} />
          <Rect x={28} y={53} width={4} height={18} fill={model.accent} />
        </>
      );
    case 'taxi':
      return <Rect x={14} y={55} width={22} height={8} rx={2} fill={model.accent} />;
    case 'police':
      return (
        <>
          <Rect x={5} y={12} width={40} height={14} fill={model.accent} />
          <Rect x={11} y={55} width={14} height={7} rx={2} fill="#EF4444" />
          <Rect x={25} y={55} width={14} height={7} rx={2} fill="#3B82F6" />
        </>
      );
    default:
      return null;
  }
};

/** A car seen from above, stretched to its container. Memoised: it only moves, never changes. */
export const RaceCar = React.memo<{ model: CarModel }>(({ model }) => (
  <Svg width="100%" height="100%" viewBox="0 0 50 100" preserveAspectRatio="none">
    {model.shape === 'formula' ? (
      <Formula model={model} />
    ) : (
      <>
        <Tyres />
        {model.shape === 'sport' ? (
          <Path
            d="M12 3 Q25 -1 38 3 Q46 9 46 26 L44 52 L47 74 V90 Q46 97 38 97 H12 Q4 97 3 90 V74 L6 52 L4 26 Q4 9 12 3 Z"
            fill={model.body}
          />
        ) : (
          <Rect
            x={4}
            y={2}
            width={42}
            height={96}
            rx={model.shape === 'sedan' ? 11 : 6}
            fill={model.body}
          />
        )}
        <Extra model={model} />
        <Cabin model={model} />
        <Lights />
      </>
    )}
  </Svg>
));
