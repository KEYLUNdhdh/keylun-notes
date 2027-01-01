/* This is a script to build the site with Pagefind */

const { execSync } = require('child_process');
const { existsSync, readFileSync, readdirSync } = require('fs');
const { join } = require('path');
const { checkHomeTitle } = require('./check-home-title.cjs');

// Detect the platform
function detectPlatform() {
    // Check environment variables
    if (process.env.GITHUB_ACTIONS) {
        return 'github';
    }
    if (process.env.CF_PAGES) {
        return 'cloudflare';
    }
    if (process.env.NETLIFY) {
        return 'netlify';
    }
    if (process.env.EDGEONE) {
        return 'edgeone';
    }
    if (process.env.VERCEL) {
        return 'vercel';
    }

    // Check if specific directories exist
    if (existsSync('.vercel')) {
        return 'vercel';
    }

    // Default to standard dist directory
    return 'default';
}

// Get Pagefind output directory
function getPagefindOutputDir(platform) {
    const outputDirs = {
        default: 'dist',
        github: 'dist',
        cloudflare: 'dist',
        netlify: 'dist',
        edgeone: 'dist',
        vercel: '.vercel/output/static',
    };

    return outputDirs[platform] || 'dist';
}

// The private route is served exclusively by a Pages Function, including on direct visits.
// Fail before indexing or deploying a static fallback or a public navigation link.
function checkPrivateRoute(outputDir) {
    for (const path of ['me', 'me.html', '.private', '.dev.vars', 'workers/github-space.js']) {
        if (existsSync(join(outputDir, path))) {
            throw new Error(`Private path found in static output: ${path}`);
        }
    }
    for (const path of readdirSync(outputDir, { recursive: true })) {
        if (!/\.(?:m?js|html|map)$/i.test(path)) continue;
        const text = readFileSync(join(outputDir, path), 'utf8');
        if (text.includes('https://status.internal/legacy') || text.includes('__Host-space-')) {
            throw new Error(`Server-side private route bundled into static output: ${path}`);
        }
    }
    const home = readFileSync(join(outputDir, 'index.html'), 'utf8');
    if (/\bhref=["'](?:(?:https:\/\/keylun\.top)?\/me\/?(?:[?#]|["'])|(?:https:)?\/\/me\.keylun\.top(?:[/?#]|["']))/i.test(home)) {
        throw new Error('The private route must not be linked from the public homepage.');
    }
}

// Main function
function main() {
    const platform = detectPlatform();
    const outputDir = getPagefindOutputDir(platform);

    console.log(`🚀 Detected deployment platform: ${platform}`);
    console.log(`📁 Pagefind output directory: ${outputDir}`);

    try {
        // Run Astro build
        console.log('🔨 Running Astro build...');
        execSync(`npx astro build`.trim(), {
            stdio: 'inherit',
            cwd: process.cwd() // Ensure in the correct directory
        });

        // Check if output directory exists
        if (!existsSync(outputDir)) {
            console.error(`❌ Output directory does not exist: ${outputDir}`);
            process.exit(1);
        }

        checkPrivateRoute(outputDir);
        checkHomeTitle(readFileSync(join(outputDir, 'index.html'), 'utf8'));

        // Run Pagefind
        console.log(`🔍 Running Pagefind search index generation...`);
        execSync(`npx pagefind --site ${outputDir}`, {
            stdio: 'inherit',
            cwd: process.cwd() // Ensure in the correct directory
        });

        console.log('✅ Build completed!');
        console.log(`📊 Search index generated at: ${outputDir}/pagefind/`);

    } catch (error) {
        console.error('❌ Build failed:', error.message);
        process.exit(1);
    }
}

if (require.main === module) main();
module.exports = { checkPrivateRoute };
