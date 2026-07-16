FROM node:20-slim

# Install OS-level dependencies required for compiling and running node-canvas
RUN apt-get update && apt-get install -y \
    build-essential \
    libcairo2-dev \
    libpango1.0-dev \
    libjpeg-dev \
    libgif-dev \
    librsvg2-dev \
    && rm -rf /var/lib/apt/lists/*

# Set working directory inside container
WORKDIR /usr/src/app

# Copy backend package configuration first
COPY server/package*.json ./

# Install packages
RUN npm install --production

# Copy backend server files
COPY server/ .

# Expose server port
EXPOSE 5000

ENV NODE_ENV=production

# Boot the Express app
CMD ["node", "index.js"]
