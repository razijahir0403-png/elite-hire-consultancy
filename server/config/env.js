const path = require('path');
const dotenv = require('dotenv');
const { getUploadsRoot } = require('../utils/clientDocumentPaths');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const requiredAlways = ['MONGO_URI', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI'];
const requiredInProduction = ['JWT_SECRET', 'CLIENT_URL'];

const validateEnv = () => {
  const required = [...requiredAlways];
  if (process.env.NODE_ENV === 'production') {
    required.push(...requiredInProduction);
  }

  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
};

module.exports = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGO_URI || process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  clientUrl: process.env.CLIENT_URL,
  serveClient: process.env.SERVE_CLIENT === 'true',
  uploadsRoot: getUploadsRoot(),
  validateEnv,
};
