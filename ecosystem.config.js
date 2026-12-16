module.exports = {
  apps: [
    {
      name: "phanboncamau-test",
      script: "app.js",
      env: {
        NODE_ENV: "test",
      },
    },
    {
      name: "phanboncamau-prod",
      script: "app.js",
      env: {
        NODE_ENV: "prod",
      },
    },
  ],
};
