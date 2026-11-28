// pm2 process file. Started by deploy/setup.sh as the "maddux" user.
module.exports = {
  apps: [
    {
      name: "maddux",
      cwd: __dirname,
      script: "node_modules/next/dist/bin/next",
      args: `start -H 127.0.0.1 -p ${process.env.PORT || 3077}`,
      env: { NODE_ENV: "production" },
      max_memory_restart: "600M",
      time: true,
    },
  ],
};
