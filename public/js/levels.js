// Level data. ground: [x0, x1, topY]; plats: [x, y, width] (one-way);
// enemies: [type, x, onPlatform?]; items: [kind, x, y]; barrels: [x]
window.LEVELS = [
  {
    id: 1, name: 'Port Royal Docks', theme: 'port', bg: 'bg_port', width: 6000, arena: 4700, checkpoint: 2700, music: 'sea',
    intro: 'The Royal Navy has impounded your ship, the Crimson Gull. Fight through the docks and take her back!',
    boss: { type: 'harrow', name: 'Lt. Edmund Harrow', title: 'Royal Navy Pirate-Hunter', portrait: 'p_harrow' },
    ground: [[0, 1000, 470], [1140, 1900, 470], [1900, 2500, 420], [2640, 3300, 470], [3300, 3700, 430], [3820, 6000, 470]],
    plats: [[700, 370, 160], [1350, 360, 160], [1600, 290, 128], [2100, 320, 160], [2900, 360, 192], [3450, 330, 128], [4100, 370, 160]],
    enemies: [['thug', 800], ['redcoat', 1350], ['thug', 1750], ['marine', 2250], ['redcoat', 2850], ['thug', 3100], ['marine', 3500], ['redcoat', 3950], ['redcoat', 4350], ['thug', 4500]],
    items: [['gem', 1665, 250], ['health', 2160, 280], ['ammo', 2960, 320], ['gem', 3500, 290], ['chest', 4170, 340], ['health', 4500, 430], ['ammo', 1400, 320]],
    barrels: [520, 1250, 2350, 3050, 4000],
  },
  {
    id: 2, name: 'Isle of Whispers', theme: 'jungle', bg: 'bg_jungle', width: 6000, arena: 4700, checkpoint: 2800, music: 'calm',
    intro: 'Harrow talked: the Admiral\'s map was sold to a voodoo smuggler hiding in the jungle ruins. Find her.',
    boss: { type: 'zuela', name: 'Mama Zuela', title: 'Voodoo Smuggler Queen', portrait: 'p_zuela' },
    ground: [[0, 800, 470], [950, 1500, 430], [1650, 2100, 470], [2100, 2600, 400], [2760, 3300, 470], [3460, 3900, 430], [4040, 6000, 470]],
    plats: [[1100, 330, 128], [1820, 350, 128], [2300, 290, 160], [2550, 230, 128], [2950, 360, 160], [3150, 280, 128], [3700, 320, 160], [4200, 360, 160]],
    enemies: [['smuggler', 600], ['cultist', 1350], ['smuggler', 1900], ['cultist', 2450], ['smuggler', 2900], ['smuggler', 3150], ['cultist', 3800], ['smuggler', 4250], ['cultist', 4450], ['smuggler', 4600]],
    items: [['gem', 1160, 290], ['health', 2000, 430], ['gem', 2360, 250], ['ammo', 3200, 240], ['chest', 2580, 200], ['health', 4300, 320], ['ammo', 1500, 380]],
    barrels: [400, 1200, 2250, 3000, 4100],
  },
  {
    id: 3, name: 'Skull Cove', theme: 'cove', bg: 'bg_cove', width: 6000, arena: 4700, checkpoint: 2600, music: 'sea',
    intro: 'The map leads to Skull Cove, where drowned men walk and the Admiral\'s bosun guards the way to the Black Tide.',
    boss: { type: 'grimm', name: 'Bosun Silas Grimm', title: 'The Cursed Bosun', portrait: 'p_grimm' },
    ground: [[0, 700, 470], [840, 1400, 470], [1540, 1700, 420], [1840, 2400, 470], [2540, 3200, 450], [3340, 3900, 470], [4050, 6000, 470]],
    plats: [[1000, 350, 160], [1560, 300, 128], [2000, 340, 160], [2250, 270, 128], [2700, 330, 160], [3000, 260, 128], [3500, 350, 160], [4250, 360, 160]],
    enemies: [['drowned', 500], ['pirate', 1100], ['drowned', 1300], ['pirate', 2000], ['drowned', 2250], ['pirate', 2800], ['drowned', 3050], ['pirate', 3600], ['drowned', 3800], ['pirate', 4300], ['drowned', 4500]],
    items: [['gem', 1060, 310], ['health', 1620, 260], ['gem', 2310, 230], ['ammo', 2760, 290], ['chest', 3040, 230], ['health', 3700, 430], ['ammo', 4300, 320]],
    barrels: [350, 1200, 2150, 2900, 4150],
  },
  {
    id: 4, name: 'The Black Tide', theme: 'ghost', bg: 'bg_ghost', width: 6200, arena: 4900, checkpoint: 2700, music: 'boss', final: true,
    intro: 'Board the ghost ship Black Tide. Admiral Mortlock waits on the quarterdeck with the stolen Heart of Tides.',
    boss: { type: 'mortlock', name: 'Admiral Vane Mortlock', title: 'Master of the Black Tide', portrait: 'p_mortlock' },
    ground: [[0, 900, 470], [1040, 1700, 440], [1840, 2500, 470], [2640, 3300, 420], [3440, 4000, 470], [4120, 6200, 470]],
    plats: [[600, 360, 160], [1250, 330, 160], [1500, 260, 128], [2050, 350, 192], [2800, 310, 160], [3050, 240, 128], [3600, 350, 160], [4300, 360, 160]],
    enemies: [['skeleton', 700], ['ghost', 1300], ['skeleton', 1550], ['skeleton', 2000], ['ghost', 2300], ['skeleton', 2850], ['ghost', 3150], ['skeleton', 3650], ['ghost', 3850], ['skeleton', 4400], ['ghost', 4650]],
    items: [['gem', 1560, 220], ['health', 2100, 310], ['gem', 3100, 200], ['ammo', 2860, 270], ['chest', 3640, 320], ['health', 4500, 430], ['ammo', 1300, 290], ['health', 3000, 380], ['heart', 4300, 300], ['life', 1500, 200]],
    barrels: [450, 1150, 2200, 3100, 4250],
  },
];
