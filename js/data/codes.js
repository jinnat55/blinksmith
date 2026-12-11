// Diagnostic code tables. Each entry is a short summary in our own words; the linked
// vendor page is the authority. Checked on 2026-12-11.

const t = (meaning, step) => ({ meaning, step });
const mem = 'Power off, unplug, reseat the memory modules, then test one at a time.';
const bios = 'Run the maker’s BIOS recovery or reflash steps. If it stays, contact support.';
const svc = 'This usually needs a repair centre. Quote this code to them.';
const cmos = 'Reseat or replace the coin-cell (CMOS) battery, then power on again.';
const nopost = 'Disconnect extras, reseat cards and cables, then try again.';
const cool = 'Clear the vents, let it cool, and keep it on a hard surface.';

const dellShared = {
  '2,1': t('Processor (CPU) failure', svc),
  '2,2': t('Motherboard: BIOS or ROM failure', bios),
  '2,3': t('No memory (RAM) detected', mem),
  '2,4': t('Memory (RAM) failure', mem),
  '2,5': t('Invalid memory installed', mem),
  '2,6': t('Motherboard or chipset error', bios),
  '2,7': t('Screen (LCD) failure', svc),
  '3,1': t('CMOS (clock) battery failure', cmos),
  '3,2': t('PCI or video card / chip failure', svc),
  '3,3': t('BIOS recovery image not found', bios),
  '3,4': t('BIOS recovery image found but invalid', bios),
};

export const FAMILIES = [
  {
    id: 'dell-laptop', name: 'Dell Latitude / XPS laptop', device: 'laptop', shape: 'pair', colours: ['amber', 'white'],
    how: 'Battery LED: amber blinks, pause, white blinks.',
    sources: [
      ['Dell: Latitude diagnostic LEDs', 'https://www.dell.com/support/kbdoc/en-us/000131044/diagnostic-and-battery-indicators-for-dell-latitude-laptops-and-tablets'],
      ['Dell: XPS laptop diagnostic indicators', 'https://www.dell.com/support/kbdoc/en-us/000141206/a-reference-guide-to-the-xps-notebook-diagnostic-indicators'],
    ],
    codes: {
      ...dellShared,
      '3,5': t('Power rail failure (XPS)', svc),
      '3,6': t('BIOS flash corruption detected (XPS)', bios),
      '3,7': t('Management Engine did not reply (XPS)', svc),
    },
  },
  {
    id: 'dell-xps-desktop-2020', name: 'Dell XPS desktop (2020–2025)', device: 'desktop', shape: 'pair', colours: [],
    how: 'Power-button LED: first number, pause, second number.',
    sources: [['Dell: XPS desktop diagnostic indicators', 'https://www.dell.com/support/kbdoc/en-us/000145872/a-reference-guide-to-the-xps-desktop-diagnostic-indicators']],
    codes: {
      '1,2': t('TPM security chip not detected', svc),
      ...dellShared,
      '2,5': t('Memory configuration or compatibility error', mem),
      '2,7': undefined,
      '3,1': t('Bad coin-cell (CMOS) battery', cmos),
      '3,5': t('Power rail failure', svc),
      '3,6': t('System BIOS flash was not completed', bios),
      '3,7': t('Management Engine error', svc),
      '4,2': t('Power rail failure', bios),
    },
  },
  {
    id: 'dell-xps-desktop-2015', name: 'Dell XPS desktop (2015–2020)', device: 'desktop', shape: 'pair', colours: [],
    how: 'Power-button LED blinking amber: first number, pause, second number.',
    sources: [['Dell: XPS desktop diagnostic indicators', 'https://www.dell.com/support/kbdoc/en-us/000145872/a-reference-guide-to-the-xps-desktop-diagnostic-indicators']],
    codes: {
      '2,1': t('Motherboard failure', svc),
      '2,2': t('Motherboard: power supply', svc),
      '2,3': t('Motherboard: memory or CPU', mem),
      '2,4': t('Bad coin-cell (CMOS) battery', cmos),
      '2,5': t('BIOS checksum failure', bios),
      '2,6': t('Bad CPU', svc),
      '2,7': t('Memory failure', mem),
      '3,1': t('PCI device or video failure', nopost),
      '3,2': t('Video subsystem failure', nopost),
      '3,3': t('No memory detected', mem),
      '3,4': t('Storage failure', nopost),
      '3,5': t('Memory configuration or compatibility error', mem),
      '3,6': t('Motherboard failure', nopost),
      '3,7': t('Possible memory failure', mem),
    },
  },
  {
    id: 'hp', beeps: true, name: 'HP notebook or business desktop', device: 'laptop', shape: 'longshort', colours: ['red', 'white'],
    how: 'Long red blinks (category), then short white blinks (detail). Beeps follow the same long/short pattern.',
    sources: [
      ['HP: notebook beeps or blinking light', 'https://support.hp.com/us-en/document/ish_1997719-1528356-16'],
      ['HP: maintenance and service guide (PDF)', 'https://kaas.hpcloud.hp.com/pdf-public/pdf_10300705_en-US-1.pdf'],
    ],
    codes: {
      '2.2': t('BIOS main area corrupted, no recovery image', bios),
      '2.3': t('Controller policy needs a key sequence', 'Reset the embedded controller as HP describes.'),
      '2.4': t('Controller is checking or recovering the boot block', 'Wait, then reset the embedded controller if it repeats.'),
      '3.2': t('Memory did not initialise', mem),
      '3.3': t('Graphics did not initialise', svc),
      '3.4': t('Power system failure', 'Check power cables and the adapter rating.'),
      '3.5': t('Processor not detected', svc),
      '3.6': t('Processor does not support an enabled feature', 'Clear CMOS and leave that setting off.'),
      '3.7': t('A side panel is not installed (desktops)', 'Refit the side panel.'),
      '4.2': t('Processor over temperature', cool),
      '4.3': t('Room / ambient temperature too high', cool),
      '4.4': t('Graphics over temperature', cool),
      '5.2': t('No valid controller firmware found', 'Reset the embedded controller as HP describes.'),
      '5.3': t('Timed out waiting for the BIOS', 'Remove accessories and contact HP support.'),
      '5.4': t('Timed out during system-board initialisation', 'Remove accessories and contact HP support.'),
      '5.5': t('Restarted after a possible lock-up', svc),
    },
  },
  {
    id: 'rpi', name: 'Raspberry Pi', device: 'board', shape: 'rpi', colours: ['green'],
    how: 'Activity LED: long flashes first (sometimes none), then short flashes.',
    sources: [['Raspberry Pi documentation: LED warning codes (CC BY-SA 4.0)', 'https://www.raspberrypi.com/documentation/computers/configuration.html#check-led-warning-codes']],
    codes: Object.fromEntries([
      ['0,3', 'Generic failure to boot', 'Re-write the SD card with a fresh image.'],
      ['0,4', 'start*.elf not found', 'Re-write the SD card with a fresh image.'],
      ['0,7', 'Kernel image not found', 'Re-write the SD card with a fresh image.'],
      ['0,8', 'SDRAM failure', 'Update firmware; the board may be faulty.'],
      ['0,9', 'Insufficient SDRAM', 'Use an image that fits this model.'],
      ['0,10', 'In HALT state', 'The Pi was shut down; power-cycle it.'],
      ['1,2', 'SD card overcurrent detected', 'Remove the card and inspect it and the slot.'],
      ['2,1', 'Partition is not FAT', 'Re-write the SD card with a fresh image.'],
      ['2,2', 'Failed to read from partition', 'Try another SD card.'],
      ['2,3', 'Extended partition is not FAT', 'Re-write the SD card with a fresh image.'],
      ['2,4', 'File signature / hash mismatch (Pi 4, 5)', 'Re-write the SD card with a fresh image.'],
      ['3,1', 'SPI EEPROM error (Pi 4, 5)', 'Recover the bootloader with Raspberry Pi Imager.'],
      ['3,2', 'SPI EEPROM is write protected (Pi 4, 5)', 'Check the EEPROM write-protect setting.'],
      ['3,3', 'I2C error (Pi 4, 5)', 'Remove add-on boards and retry.'],
      ['3,4', 'Secure-boot configuration is not valid', 'Check the secure-boot setup.'],
      ['4,3', 'RP1 chip not found', 'Contact the reseller.'],
      ['4,4', 'Unsupported board type', 'Use a newer OS image.'],
      ['4,5', 'Fatal firmware error', 'Recover the bootloader.'],
      ['4,6', 'Power failure type A', 'Use the recommended power supply.'],
      ['4,7', 'Power failure type B', 'Use the recommended power supply.'],
    ].map(([k, m, s]) => [k, t(m, s)])),
  },
  {
    id: 'dell-beeps', beeps: true, name: 'Dell laptop beep count', device: 'laptop', shape: 'single', colours: [],
    how: 'The same number of beeps (or power-LED blinks) repeating.',
    sources: [['Dell: laptop beep and LED codes', 'https://www.dell.com/support/kbdoc/en-us/000132041/understanding-beep-codes-on-a-dell-notebook-pc']],
    codes: {
      '1': t('BIOS ROM failure or checksum', svc),
      '2': t('No memory (RAM) detected', mem),
      '3': t('Motherboard / chipset failure', svc),
      '4': t('Memory read/write failure', mem),
      '5': t('Real-time clock (CMOS battery) failure', cmos),
      '6': t('Video card or chip failure', svc),
      '7': t('Processor (CPU) failure', svc),
      '8': t('Screen (LCD) failure', svc),
    },
  },
  {
    id: 'ami', beeps: true, blinks: false, name: 'Older PC with AMIBIOS8', device: 'desktop', shape: 'single', colours: [],
    how: 'Short beeps during start-up.',
    sources: [['American Megatrends: AMIBIOS8 checkpoint and beep codes (PDF)', 'https://www.congatec.com/fileadmin/user_upload/Documents/Others/AMIBIOS8_Checkpoint_and_Beep_Code_List_PUB.pdf']],
    codes: {
      '1': t('Memory refresh timer error', mem),
      '3': t('Base memory read/write error', mem),
      '6': t('Keyboard controller command failed', svc),
      '7': t('Processor exception error', svc),
      '8': t('Display memory error (video adapter)', 'Reseat the graphics card, or try another.'),
    },
  },
];

export const familyById = id => FAMILIES.find(f => f.id === id);

/** The code string a family would read from these blink groups, or null if the shape cannot be it. */
export function codeFor(family, groups) {
  if (!groups.length) return null;
  if (family.shape === 'single') return groups.length === 1 ? String(groups[0].count) : null;
  if (family.shape === 'pair') {
    if (groups.length !== 2 || groups.some(g => g.length === 'long')) return null;
    return `${groups[0].count},${groups[1].count}`;
  }
  if (family.shape === 'longshort') {
    if (groups.length !== 2) return null;
    const [a, b] = groups;
    const byColour = a.colour === 'red' && b.colour === 'white';
    if (!byColour && !(a.length === 'long' && b.length === 'short')) return null;
    return `${a.count}.${b.count}`;
  }
  // Raspberry Pi: optional long flashes, then short flashes
  if (groups.length === 1) return groups[0].length === 'short' ? `0,${groups[0].count}` : null;
  if (groups.length === 2 && groups[0].length === 'long' && groups[1].length === 'short') {
    return `${groups[0].count},${groups[1].count}`;
  }
  return null;
}

function colourFit(family, groups) {
  const seen = groups.map(g => g.colour).filter(Boolean);
  if (!family.colours.length || !seen.length) return 0;
  const wanted = family.colours.length === 1 ? groups.map(() => family.colours[0]) : family.colours;
  const hits = groups.filter((g, i) => g.colour === wanted[i]).length;
  return hits === groups.length ? 2 : hits ? 0 : -2;
}

/**
 * Which devices could this pattern belong to? Best fit first.
 * @param {string} [familyId] restrict to the device the user picked
 */
export function lookup(groups, kind = 'video', familyId = '') {
  const pool = familyId ? [familyById(familyId)].filter(Boolean) : FAMILIES;
  const out = [];
  for (const family of pool) {
    // a sound can only come from machines that beep, and some tables are for sound only
    if (kind === 'audio' ? !family.beeps : family.blinks === false) continue;
    const code = codeFor(family, groups);
    if (code === null) continue;
    const entry = family.codes[code];
    let score = kind === 'audio' ? 0 : colourFit(family, groups);
    if (family.shape === 'longshort' && groups[0].length === 'long') score += 2;
    if (family.shape === 'rpi' && groups.length === 2) score += 2;
    if (family.id === 'dell-laptop') score += 0.5;
    out.push({ family, code, entry: entry || null, score, colourMismatch: kind !== 'audio' && colourFit(family, groups) < 0 });
  }
  return out.sort((a, b) => (!!b.entry - !!a.entry) || b.score - a.score);
}
