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

# Set working directory
WORKDIR /usr/src/app

# Copy dependency manifests
COPY package*.json ./

# Install project packages
RUN npm install --production

# Copy remaining source code files
COPY . .

# Expose backend service port
EXPOSE 5000

# Set environment production flag
ENV NODE_ENV=production

# Boot server
CMD ["node", "index.js"]
