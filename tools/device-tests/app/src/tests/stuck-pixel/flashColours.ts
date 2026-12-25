/** The order the flasher shows them in; pure primaries drive each sub-pixel fully on and off. */
export const FLASH_COLOURS = [
  { name: 'red', value: '#ff0000' },
  { name: 'green', value: '#00ff00' },
  { name: 'blue', value: '#0000ff' },
  { name: 'white', value: '#ffffff' },
  { name: 'black', value: '#000000' },
] as const;
