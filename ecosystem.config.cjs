module.exports = {
  apps: [
    {
      name: 'rohit-365-tracker',
      script: 'server/index.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        APP_TIMEZONE: 'Asia/Kolkata',
      },
    },
  ],
};
