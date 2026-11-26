const dns = require("dns");

dns.setServers(["8.8.8.8", "8.8.4.4"]);

require("dotenv").config();

const mongoose = require("mongoose");
const Service = require("../src/models/Service");

const services = [
  {
    serviceName: "Classic Haircut & Style",
    category: "Haircut & Styling",
    description: "A precision cut, wash and finish tailored to your face shape and lifestyle.",
    price: 45,
    duration: 60,
    image: "https://images.unsplash.com/photo-1560066984-138dadb4c035?w=800",
    status: "active",
  },
  {
    serviceName: "Balayage Highlights",
    category: "Hair Coloring",
    description: "Soft, hand-painted highlights for natural dimension and a sun-kissed finish.",
    price: 120,
    duration: 150,
    image: "https://images.unsplash.com/photo-1562322140-8baeececf3df?w=800",
    status: "active",
  },
  {
    serviceName: "Keratin Smoothing Treatment",
    category: "Hair Treatment",
    description: "Frizz control and shine that leaves hair smooth, soft and easy to manage.",
    price: 95,
    duration: 90,
    image: "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=800",
    status: "active",
  },
  {
    serviceName: "Signature Glow Facial",
    category: "Facial & Skincare",
    description: "A deep-cleansing facial with hydration and a calming massage for healthy skin.",
    price: 70,
    duration: 60,
    image: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?w=800",
    status: "active",
  },
  {
    serviceName: "Evening Makeup",
    category: "Makeup",
    description: "Professional makeup for events, photos or a special night out.",
    price: 65,
    duration: 60,
    image: "https://images.unsplash.com/photo-1512496015851-a90fb38ba796?w=800",
    status: "active",
  },
  {
    serviceName: "Gel Manicure & Pedicure",
    category: "Manicure & Pedicure",
    description: "Neat nails, cuticle care and long-lasting gel colour for hands and feet.",
    price: 55,
    duration: 75,
    image: "https://images.unsplash.com/photo-1604654894610-df63bc536371?w=800",
    status: "active",
  },
  {
    serviceName: "Aromatherapy Massage",
    category: "Spa & Massage",
    description: "A relaxing full-body massage with warm oils to ease tension and restore calm.",
    price: 85,
    duration: 60,
    image: "https://images.unsplash.com/photo-1515377905703-c4788e51af15?w=800",
    status: "active",
  },
  {
    serviceName: "Express Blowout",
    category: "Haircut & Styling",
    description: "A quick wash and blow-dry for a polished, salon-fresh look.",
    price: 35,
    duration: 30,
    image: "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=800",
    status: "active",
  },
];

async function seed() {
  if (!process.env.MONGODB_URI) {
    throw new Error("Please set MONGODB_URI in salonbook-server/.env first.");
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: process.env.MONGODB_DB_NAME || undefined,
  });

  for (const service of services) {
    service.serviceName = service.serviceName.trim();
    await Service.updateOne(
      { serviceName: service.serviceName },
      { $setOnInsert: service },
      { upsert: true }
    );
  }

  console.log(`${services.length} salon services are ready in the database.`);
  await mongoose.disconnect();
}

seed().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
