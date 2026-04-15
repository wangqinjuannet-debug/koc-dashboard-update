const axios = require('axios');

module.exports = async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const { tag, startDate, endDate } = req.body;
        const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;

        if (!YOUTUBE_API_KEY) {
            return res.status(500).json({ success: false, error: 'YouTube API Key not configured' });
        }

        let allVideos = [];
        let nextPageToken = '';
        let pageCount = 0;
        const maxPages = 5;

        do {
            const searchParams = {
                part: 'snippet',
                q: tag,
                type: 'video',
                order: 'date',
                publishedAfter: new Date(startDate).toISOString(),
                publishedBefore: new Date(endDate + 'T23:59:59').toISOString(),
                maxResults: 50,
                key: YOUTUBE_API_KEY,
            };
            if (nextPageToken) searchParams.pageToken = nextPageToken;

            const searchRes = await axios.get('https://www.googleapis.com/youtube/v3/search', { params: searchParams });
            const items = searchRes.data.items || [];
            const videoIds = items.map(item => item.id.videoId).filter(Boolean);

            if (videoIds.length === 0) break;

            const statsRes = await axios.get('https://www.googleapis.com/youtube/v3/videos', {
                params: {
                    part: 'statistics,contentDetails,snippet',
                    id: videoIds.join(','),
                    key: YOUTUBE_API_KEY,
                }
            });

            const channelIds = [...new Set(statsRes.data.items.map(v => v.snippet.channelId))];
            let channelMap = {};

            for (let i = 0; i < channelIds.length; i += 50) {
                const batch = channelIds.slice(i, i + 50);
                const channelRes = await axios.get('https://www.googleapis.com/youtube/v3/channels', {
                    params: {
                        part: 'statistics',
                        id: batch.join(','),
                        key: YOUTUBE_API_KEY,
                    }
                });
                channelRes.data.items.forEach(ch => {
                    channelMap[ch.id] = parseInt(ch.statistics.subscriberCount) || 0;
                });
            }

            for (const video of statsRes.data.items) {
                const duration = video.contentDetails.duration;
                const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
                const seconds = match ? (parseInt(match[1]||0)*3600 + parseInt(match[2]||0)*60 + parseInt(match[3]||0)) : 0;
                const isShort = seconds <= 180;

                const views = parseInt(video.statistics.viewCount) || 0;
                const likes = parseInt(video.statistics.likeCount) || 0;
                const comments = parseInt(video.statistics.commentCount) || 0;
                const shares = 0;
                const favorites = 0;
                const engagementRate = views > 0 ? ((likes + comments + shares + favorites) / views) : 0;

                allVideos.push({
                    video_url: `https://www.youtube.com/watch?v=${video.id}`,
                    platform: 'YouTube',
                    video_type: isShort ? 'Short' : 'Long',
                    publish_date: video.snippet.publishedAt.split('T')[0],
                    title: video.snippet.title,
                    description: (video.snippet.description || '').substring(0, 300),
                    views, likes, comments, shares, favorites,
                    author_id: video.snippet.channelTitle,
                    author_url: `https://www.youtube.com/channel/${video.snippet.channelId}`,
                    author_followers: channelMap[video.snippet.channelId] || 0,
                    engagement_rate: Math.round(engagementRate * 1000000) / 1000000,
                    tag: tag,
                });
            }

            nextPageToken = searchRes.data.nextPageToken || '';
            pageCount++;
        } while (nextPageToken && pageCount < maxPages);

        return res.status(200).json({ success: true, data: allVideos, count: allVideos.length });

    } catch (error) {
        console.error('[YouTube Error]', error.response?.data || error.message);
        return res.status(500).json({
            success: false,
            error: error.response?.data?.error?.message || error.message
        });
    }
};