// Ayudas visuales de juego (todas opcionales desde Ajustes).

export interface AidSettings {
  /** Flecha en el borde de la pantalla hacia la pelota cuando no se ve. */
  ballArrow: boolean;
  /** Flecha hacia el pad de turbo activo más cercano cuando queda poco turbo. */
  padArrow: boolean;
  /** Línea de trayectoria prevista de la pelota. */
  trajectory: boolean;
  /** Marcador en el suelo donde aterrizará el coche cuando está en el aire. */
  landing: boolean;
  /** Mantiene visible la ayuda de controles durante toda la partida. */
  longHint: boolean;
  /** Modo fácil: dirección suavizada al ir rápido y enderezado automático en el aire. */
  easyDrive: boolean;
}

export const DEFAULT_AIDS: AidSettings = {
  ballArrow: true,
  padArrow: true,
  trajectory: true,
  landing: true,
  longHint: true,
  easyDrive: false,
};

export const AID_LABELS: { key: keyof AidSettings; label: string }[] = [
  { key: 'ballArrow', label: 'Flecha hacia la pelota (cuando no está en pantalla)' },
  { key: 'padArrow', label: 'Flecha al pad de turbo más cercano (con poco turbo)' },
  { key: 'trajectory', label: 'Trayectoria prevista de la pelota' },
  { key: 'landing', label: 'Marcador de aterrizaje en el suelo (en el aire)' },
  { key: 'longHint', label: 'Mostrar la ayuda de controles más tiempo' },
  {
    key: 'easyDrive',
    label: 'Modo fácil: dirección suave a gran velocidad y coche que se endereza solo en el aire',
  },
];

export const AID_KEYS = AID_LABELS.map((a) => a.key);
