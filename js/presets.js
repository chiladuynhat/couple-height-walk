window.CoupleWalk = window.CoupleWalk || {};

window.CoupleWalk.PRESETS = {
  boyOutfits: [
    {
      id: "seoul-night",
      name: "Dạo phố Hàn Quốc",
      swatch: "linear-gradient(135deg, #252834 55%, #f0e8dc 55%)",
      topStyle: "bomber",
      outerColor: "#1f232e",
      outerShadow: "#141720",
      outerHighlight: "#31384a",
      innerColor: "#ebe5dc",
      collarColor: "#d9d1c5",
      pantsStyle: "relaxed",
      pantsColor: "#2c3448",
      pantsShadow: "#1e2433",
      shoeStyle: "sneaker",
      shoeColor: "#f0eee9",
      shoeAccent: "#2b3142",
      soleColor: "#d6d3cb",
      bagColor: "#f3efe8",
      bagStrap: "#191c24",
      capColor: "#d4c4b0",
      capBrim: "#b9a690"
    },
    {
      id: "trench-gentleman",
      name: "Trench Coat Lịch Lãm",
      swatch: "linear-gradient(135deg, #b08b66 55%, #1d2028 55%)",
      topStyle: "trench",
      outerColor: "#b8936d",
      outerShadow: "#8d6c4c",
      outerHighlight: "#d1ae89",
      innerColor: "#1d202a",
      collarColor: "#2a2e3b",
      pantsStyle: "tailored",
      pantsColor: "#1d2029",
      pantsShadow: "#12141b",
      shoeStyle: "loafer",
      shoeColor: "#2b201c",
      shoeAccent: "#4d3930",
      soleColor: "#17110e",
      bagColor: "#332620",
      bagStrap: "#231a16",
      capColor: "#2a2d36",
      capBrim: "#1d1f26"
    },
    {
      id: "varsity-clean",
      name: "Varsity Năng Động",
      swatch: "linear-gradient(135deg, #253b59 55%, #ede6da 55%)",
      topStyle: "varsity",
      outerColor: "#243a58",
      outerShadow: "#18283e",
      outerHighlight: "#355178",
      sleeveColor: "#ede6da",
      innerColor: "#f7f5f0",
      collarColor: "#dce4f0",
      pantsStyle: "denim",
      pantsColor: "#465e7e",
      pantsShadow: "#31445e",
      shoeStyle: "sneaker",
      shoeColor: "#f5f4f0",
      shoeAccent: "#243a58",
      soleColor: "#d8dbe2",
      bagColor: "#232a36",
      bagStrap: "#151921",
      capColor: "#243a58",
      capBrim: "#192940"
    }
  ],

  girlOutfits: [
    {
      id: "pastel-cardigan",
      name: "Cardigan Hồng & Ống Rộng",
      swatch: "linear-gradient(135deg, #f3a9be 55%, #f5f2ee 55%)",
      topStyle: "cardigan",
      outerColor: "#f1a7bd",
      outerShadow: "#cf7d97",
      outerHighlight: "#ffc4d5",
      innerColor: "#fff8fa",
      buttonColor: "#fff4f7",
      bottomStyle: "wide-pants",
      bottomColor: "#f3f1ee",
      bottomShadow: "#d5cfd0",
      shoeStyle: "platform",
      shoeColor: "#ffffff",
      shoeAccent: "#f1a7bd",
      soleColor: "#e2dde0",
      ribbonColor: "#f29ab4",
      bagColor: "#fff7f9",
      bagStrap: "#d7b4be"
    },
    {
      id: "tweed-pleated",
      name: "Tweed Kem & Váy Xếp Ly",
      swatch: "linear-gradient(135deg, #f1e8dc 55%, #373c56 55%)",
      topStyle: "tweed",
      outerColor: "#efe7dc",
      outerShadow: "#cfc2b2",
      outerHighlight: "#fcf8f2",
      innerColor: "#2b2f40",
      buttonColor: "#e4be73",
      bottomStyle: "pleated-skirt",
      bottomColor: "#353b54",
      bottomShadow: "#23283c",
      sockColor: "#f7f4f0",
      shoeStyle: "maryjane",
      shoeColor: "#262129",
      shoeAccent: "#e4be73",
      soleColor: "#171419",
      ribbonColor: "#353b54",
      bagColor: "#2b2730",
      bagStrap: "#d9b772"
    },
    {
      id: "chiffon-dress",
      name: "Đầm Midi Nàng Thơ",
      swatch: "linear-gradient(135deg, #c9a7d8 55%, #f8eef9 55%)",
      topStyle: "dress",
      outerColor: "#c8a8dc",
      outerShadow: "#9b7bb2",
      outerHighlight: "#e3cbf2",
      innerColor: "#faf4fc",
      buttonColor: "#f4e6fa",
      bottomStyle: "midi-dress",
      bottomColor: "#c8a8dc",
      bottomShadow: "#9d7cb4",
      shoeStyle: "heel",
      shoeColor: "#f5edf5",
      shoeAccent: "#b994cf",
      soleColor: "#d9cadc",
      ribbonColor: "#f3e5f8",
      bagColor: "#f7f0f9",
      bagStrap: "#d2b6de"
    }
  ],

  boyHairStyles: [
    { id: "comma", name: "Mái Comma Hàn" },
    { id: "sidepart", name: "Rẽ ngôi lãng tử" },
    { id: "wolf", name: "Layer Mullet nhẹ" }
  ],

  girlHairStyles: [
    { id: "high-bun", name: "Búi cao buộc nơ" },
    { id: "long-wave", name: "Xoăn sóng dài" },
    { id: "half-up", name: "Buộc nửa dịu dàng" }
  ],

  hairColors: [
    { id: "obsidian", name: "Đen tuyền", base: "#1d1d24", shadow: "#101016", highlight: "#454759" },
    { id: "espresso", name: "Nâu sô-cô-la", base: "#473026", shadow: "#2b1b15", highlight: "#7a5543" },
    { id: "chestnut", name: "Nâu hạt dẻ", base: "#6f4936", shadow: "#492d20", highlight: "#a6765b" },
    { id: "milktea", name: "Nâu trà sữa", base: "#9b7b62", shadow: "#6d523f", highlight: "#cfb196" },
    { id: "ash", name: "Khói bạc ánh xanh", base: "#5e6879", shadow: "#3a414f", highlight: "#95a3b8" }
  ],

  sceneMoods: [
    {
      id: "night-lamps",
      name: "Đêm Phố Đèn Vàng",
      swatch: "linear-gradient(135deg, #211a2b 50%, #f5c26b 50%)",
      skyTop: "#1a1724",
      skyMid: "#241d2c",
      skyBottom: "#2f232c",
      hillBack: "#221b29",
      hillFront: "#2c2231",
      buildingFar: "#1e1927",
      buildingNear: "#251e2c",
      windowColor: "rgba(255, 206, 124, 0.72)",
      lampPole: "#17141f",
      lampHead: "#ffdfa0",
      lampGlow: [255, 206, 118],
      sidewalkTop: "#3d333c",
      sidewalkEdge: "#2d252e",
      roadTop: "#1c1a24",
      roadBottom: "#14121a",
      roadDash: "rgba(255, 240, 224, 0.14)",
      particleType: "firefly",
      rimWarmth: 1.0
    },
    {
      id: "golden-sunset",
      name: "Hoàng Hôn Chiều Tà",
      swatch: "linear-gradient(135deg, #4b325c 45%, #f0926e 100%)",
      skyTop: "#2b2243",
      skyMid: "#6c3f63",
      skyBottom: "#d87d69",
      hillBack: "#3d2a49",
      hillFront: "#32223d",
      buildingFar: "#2a1e38",
      buildingNear: "#22182f",
      windowColor: "rgba(255, 225, 165, 0.7)",
      lampPole: "#1d1527",
      lampHead: "#ffe2b0",
      lampGlow: [255, 186, 120],
      sidewalkTop: "#493747",
      sidewalkEdge: "#342634",
      roadTop: "#241b2c",
      roadBottom: "#191220",
      roadDash: "rgba(255, 220, 195, 0.18)",
      particleType: "dust",
      rimWarmth: 0.85
    },
    {
      id: "sakura-twilight",
      name: "Đêm Hoa Anh Đào",
      swatch: "linear-gradient(135deg, #1d2238 50%, #f5b3c8 50%)",
      skyTop: "#15192e",
      skyMid: "#232442",
      skyBottom: "#382c48",
      hillBack: "#221f3a",
      hillFront: "#2c2442",
      buildingFar: "#1b1c34",
      buildingNear: "#22213d",
      windowColor: "rgba(255, 212, 168, 0.65)",
      lampPole: "#151629",
      lampHead: "#ffd8c4",
      lampGlow: [255, 196, 178],
      sidewalkTop: "#3a3247",
      sidewalkEdge: "#2a2336",
      roadTop: "#1c1a2b",
      roadBottom: "#141220",
      roadDash: "rgba(255, 220, 236, 0.16)",
      particleType: "sakura",
      rimWarmth: 0.9
    }
  ],

  getHeightDiffNote(boyCm, girlCm) {
    const diff = boyCm - girlCm;
    const absDiff = Math.abs(diff);
    if (absDiff <= 2) return "Ngang tầm mắt siêu hợp cạ";
    if (diff > 0) {
      if (diff <= 8) return "Gần ngang tầm nhìn ấm áp";
      if (diff <= 14) return "Vừa tầm hôn trán ngọt ngào";
      if (diff <= 20) return "Chênh lệch vàng · tựa vai siêu êm";
      if (diff <= 28) return "Ôm trọn vào lòng cực tình";
      return "Cặp đôi đũa lệch đáng yêu";
    } else {
      if (absDiff <= 10) return "Nàng cao ráo cực cuốn hút";
      return "Cặp đôi cá tính nổi bật";
    }
  }
};
