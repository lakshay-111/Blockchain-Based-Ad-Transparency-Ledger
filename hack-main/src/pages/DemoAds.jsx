import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { formatBudget, tryParseJSON, EVENT_TYPES } from '../utils/blockchain';

// ─── Demo ad templates based on campaign type ───────────────
const AD_TEMPLATES = {
  search: {
    icon: '🔍',
    label: 'Google Search',
    color: 'cyan',
    ads: [
      {
        headline1: 'Cloud Hosting — 99.9% Uptime',
        headline2: 'Start Free Trial Today',
        displayUrl: 'www.cloudhost.io/enterprise',
        description: 'Deploy in seconds. Scale to millions. Enterprise-grade cloud hosting with 24/7 support, auto-scaling, and global CDN included.',
        extensions: ['Free Trial', 'Pricing', 'Enterprise Plans', 'Contact Sales'],
      },
      {
        headline1: 'Managed DevOps Tools',
        headline2: 'Automate Your Pipeline',
        displayUrl: 'www.cloudhost.io/devops',
        description: 'CI/CD, monitoring, and infrastructure as code. Everything your team needs to ship faster and more reliably.',
        extensions: ['Jenkins', 'Docker', 'Kubernetes', 'Terraform'],
      },
    ],
  },
  display: {
    icon: '🖼️',
    label: 'Display Network',
    color: 'purple',
    ads: [
      {
        title: 'Transform Your Workflow',
        subtitle: 'SaaS Platform for Modern Teams',
        cta: 'Learn More',
        tagline: 'Trusted by 10,000+ companies worldwide',
        size: '728×90 Leaderboard',
      },
      {
        title: 'Scale Without Limits',
        subtitle: 'Infrastructure That Grows With You',
        cta: 'Get Started',
        tagline: 'From startup to enterprise in one platform',
        size: '300×250 Medium Rectangle',
      },
    ],
  },
  video: {
    icon: '📺',
    label: 'YouTube Video',
    color: 'red',
    ads: [
      {
        title: 'Meet the Future of Cloud Computing',
        channel: 'CloudHost Official',
        duration: '0:30',
        views: '2.1M views',
        skipText: 'Skip Ad in 5s',
        description: 'See how CloudHost powers the world\'s fastest-growing companies. From zero to scale in minutes.',
      },
      {
        title: 'Customer Success Story: TechCorp',
        channel: 'CloudHost Official',
        duration: '0:45',
        views: '890K views',
        skipText: 'Skip Ad in 5s',
        description: 'How TechCorp reduced their infrastructure costs by 60% while tripling their uptime.',
      },
    ],
  },
  shopping: {
    icon: '🛒',
    label: 'Shopping Ads',
    color: 'orange',
    ads: [
      {
        productName: 'CloudHost Pro Server',
        price: '$29.99/mo',
        originalPrice: '$49.99/mo',
        rating: 4.8,
        reviews: 2847,
        merchant: 'cloudhost.io',
        badge: 'SALE -40%',
      },
      {
        productName: 'DevOps Toolkit Bundle',
        price: '$99.99/mo',
        originalPrice: '$149.99/mo',
        rating: 4.6,
        reviews: 1203,
        merchant: 'cloudhost.io',
        badge: 'BEST SELLER',
      },
      {
        productName: 'Enterprise Security Suite',
        price: '$199.99/mo',
        originalPrice: null,
        rating: 4.9,
        reviews: 567,
        merchant: 'cloudhost.io',
        badge: 'NEW',
      },
    ],
  },
};

function getCampaignType(campaignId) {
  const id = campaignId.toLowerCase();
  if (id.includes('001') || id.includes('search')) return 'search';
  if (id.includes('002') || id.includes('display')) return 'display';
  if (id.includes('003') || id.includes('video') || id.includes('youtube')) return 'video';
  if (id.includes('004') || id.includes('shop')) return 'shopping';
  // Default rotation
  const types = ['search', 'display', 'video', 'shopping'];
  let hash = 0;
  for (let i = 0; i < campaignId.length; i++) hash = ((hash << 5) - hash) + campaignId.charCodeAt(i);
  return types[Math.abs(hash) % types.length];
}

function StarRating({ rating }) {
  const full = Math.floor(rating);
  const partial = rating - full;
  return (
    <span className="star-rating">
      {'★'.repeat(full)}
      {partial >= 0.5 ? '★' : ''}
      {'☆'.repeat(5 - full - (partial >= 0.5 ? 1 : 0))}
      <span className="star-rating-value">{rating}</span>
    </span>
  );
}

// ─── Ad Preview Components ──────────────────────────────────

function SearchAdPreview({ ad, campaignId, budget }) {
  return (
    <div className="demo-ad search-ad">
      <div className="search-ad-badge">Ad</div>
      <div className="search-ad-url">{ad.displayUrl}</div>
      <h3 className="search-ad-headline">
        {ad.headline1} — {ad.headline2}
      </h3>
      <p className="search-ad-description">{ad.description}</p>
      <div className="search-ad-extensions">
        {ad.extensions.map((ext, i) => (
          <span key={i} className="search-ad-extension">{ext}</span>
        ))}
      </div>
      <div className="demo-ad-footer">
        <span className="demo-ad-campaign">{campaignId}</span>
        <span className="demo-ad-budget">{budget}</span>
      </div>
    </div>
  );
}

function DisplayAdPreview({ ad, campaignId, budget }) {
  return (
    <div className="demo-ad display-ad">
      <div className="display-ad-banner">
        <div className="display-ad-content">
          <div className="display-ad-logo">CH</div>
          <div className="display-ad-text">
            <h3>{ad.title}</h3>
            <p>{ad.subtitle}</p>
          </div>
          <button className="display-ad-cta">{ad.cta}</button>
        </div>
        <div className="display-ad-tagline">{ad.tagline}</div>
      </div>
      <div className="display-ad-meta">
        <span className="demo-ad-size">{ad.size}</span>
      </div>
      <div className="demo-ad-footer">
        <span className="demo-ad-campaign">{campaignId}</span>
        <span className="demo-ad-budget">{budget}</span>
      </div>
    </div>
  );
}

function VideoAdPreview({ ad, campaignId, budget }) {
  return (
    <div className="demo-ad video-ad">
      <div className="video-ad-player">
        <div className="video-ad-thumbnail">
          <div className="video-ad-play">▶</div>
          <span className="video-ad-duration">{ad.duration}</span>
        </div>
        <div className="video-ad-skip">{ad.skipText}</div>
        <div className="video-ad-overlay">
          <div className="video-ad-badge">Ad · {ad.views}</div>
        </div>
      </div>
      <div className="video-ad-info">
        <div className="video-ad-avatar">CH</div>
        <div>
          <h3 className="video-ad-title">{ad.title}</h3>
          <p className="video-ad-channel">{ad.channel}</p>
          <p className="video-ad-desc">{ad.description}</p>
        </div>
      </div>
      <div className="demo-ad-footer">
        <span className="demo-ad-campaign">{campaignId}</span>
        <span className="demo-ad-budget">{budget}</span>
      </div>
    </div>
  );
}

function ShoppingAdPreview({ ad, campaignId }) {
  return (
    <div className="demo-ad shopping-ad">
      {ad.badge && <div className="shopping-ad-badge">{ad.badge}</div>}
      <div className="shopping-ad-image">
        <div className="shopping-ad-placeholder">
          {ad.productName.includes('Server') ? '🖥️' :
           ad.productName.includes('Toolkit') ? '🧰' : '🛡️'}
        </div>
      </div>
      <div className="shopping-ad-details">
        <h4 className="shopping-ad-name">{ad.productName}</h4>
        <div className="shopping-ad-pricing">
          <span className="shopping-ad-price">{ad.price}</span>
          {ad.originalPrice && (
            <span className="shopping-ad-original">{ad.originalPrice}</span>
          )}
        </div>
        <StarRating rating={ad.rating} />
        <span className="shopping-ad-reviews">({ad.reviews.toLocaleString()} reviews)</span>
        <div className="shopping-ad-merchant">{ad.merchant}</div>
      </div>
    </div>
  );
}

// ─── Main Component ─────────────────────────────────────────

export default function DemoAds({ contract }) {
  const [campaigns, setCampaigns] = useState([]);
  const [selectedCampaign, setSelectedCampaign] = useState('all');
  const [loading, setLoading] = useState(true);
  const [liveCounters, setLiveCounters] = useState({});

  useEffect(() => {
    if (!contract) return;
    loadData();
  }, [contract]);

  // Live impression counters for demo effect
  useEffect(() => {
    const interval = setInterval(() => {
      setLiveCounters(prev => {
        const next = { ...prev };
        campaigns.forEach(c => {
          if (!next[c.id]) next[c.id] = { impressions: 0, clicks: 0 };
          next[c.id].impressions += Math.floor(Math.random() * 150) + 50;
          next[c.id].clicks += Math.floor(Math.random() * 8) + 1;
        });
        return next;
      });
    }, 2000);
    return () => clearInterval(interval);
  }, [campaigns]);

  async function loadData() {
    setLoading(true);
    try {
      const ids = await contract.getAllCampaignIds();
      const campaignList = [];

      for (const id of ids) {
        const campaign = await contract.getCampaign(id);
        const events = await contract.getEventHistory(id);
        const type = getCampaignType(id);

        // Extract delivery metrics
        let totalImpressions = 0, totalClicks = 0, totalSpend = 0;
        events.forEach(evt => {
          const t = typeof evt.eventType === 'bigint' ? Number(evt.eventType) : evt.eventType;
          if (t === 2) {
            const parsed = tryParseJSON(evt.data);
            if (typeof parsed === 'object' && parsed) {
              totalImpressions += parsed.impressions || 0;
              totalClicks += parsed.clicks || 0;
              totalSpend += parsed.spend || 0;
            }
          }
        });

        campaignList.push({
          id,
          budget: campaign.budget,
          owner: campaign.owner,
          type,
          totalImpressions,
          totalClicks,
          totalSpend,
          eventCount: events.length,
        });
      }
      setCampaigns(campaignList);
    } catch (err) {
      console.error('Failed to load campaigns:', err);
    }
    setLoading(false);
  }

  const filteredCampaigns = useMemo(() => {
    if (selectedCampaign === 'all') return campaigns;
    return campaigns.filter(c => c.id === selectedCampaign);
  }, [campaigns, selectedCampaign]);

  if (!contract) {
    return (
      <div className="page-container">
        <div className="empty-state">
          <div className="empty-icon">🦊</div>
          <h3>Connect your wallet to view demo ads</h3>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="page-container flex-center" style={{ padding: '4rem' }}>
        <span className="spinner" style={{ width: 40, height: 40 }}></span>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="flex-between">
          <div>
            <h1>🖼️ Demo Ad Gallery</h1>
            <p>Preview how ads appear across Google Search, YouTube, Display Network, and Shopping</p>
          </div>
          <Link to="/scripts" className="btn btn-secondary btn-sm" id="back-to-scripts-btn">
            ⚡ Script Runner
          </Link>
        </div>
      </div>

      {/* Campaign Filter */}
      <div className="card" style={{ marginBottom: 'var(--space-xl)' }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label" htmlFor="demo-campaign-filter">Filter by Campaign</label>
          <select
            id="demo-campaign-filter"
            className="form-select"
            value={selectedCampaign}
            onChange={(e) => setSelectedCampaign(e.target.value)}
          >
            <option value="all">All Campaigns</option>
            {campaigns.map(c => (
              <option key={c.id} value={c.id}>{c.id} — {AD_TEMPLATES[c.type]?.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Campaign Sections */}
      {filteredCampaigns.map(campaign => {
        const template = AD_TEMPLATES[campaign.type];
        if (!template) return null;
        const budget = formatBudget(campaign.budget);
        const counter = liveCounters[campaign.id] || { impressions: 0, clicks: 0 };

        return (
          <div key={campaign.id} className="demo-campaign-section">
            {/* Campaign Header */}
            <div className="demo-campaign-header">
              <div className="demo-campaign-title">
                <span className="demo-campaign-icon">{template.icon}</span>
                <div>
                  <h2>{campaign.id}</h2>
                  <span className={`badge badge-${campaign.type === 'search' ? 'info' : campaign.type === 'video' ? 'error' : campaign.type === 'shopping' ? 'warning' : 'purple'}`}>
                    {template.label}
                  </span>
                </div>
              </div>
              <div className="demo-campaign-stats">
                <div className="demo-stat-item">
                  <span className="demo-stat-label">Budget</span>
                  <span className="demo-stat-value">{budget}</span>
                </div>
                <div className="demo-stat-item">
                  <span className="demo-stat-label">Impressions</span>
                  <span className="demo-stat-value live-counter">
                    {(campaign.totalImpressions + counter.impressions).toLocaleString()}
                  </span>
                </div>
                <div className="demo-stat-item">
                  <span className="demo-stat-label">Clicks</span>
                  <span className="demo-stat-value live-counter">
                    {(campaign.totalClicks + counter.clicks).toLocaleString()}
                  </span>
                </div>
                <div className="demo-stat-item">
                  <span className="demo-stat-label">Events</span>
                  <span className="demo-stat-value">{campaign.eventCount}</span>
                </div>
              </div>
            </div>

            {/* Ad Previews */}
            <div className={`demo-ads-grid ${campaign.type === 'shopping' ? 'shopping-grid' : ''}`}>
              {campaign.type === 'search' && template.ads.map((ad, i) => (
                <SearchAdPreview key={i} ad={ad} campaignId={campaign.id} budget={budget} />
              ))}
              {campaign.type === 'display' && template.ads.map((ad, i) => (
                <DisplayAdPreview key={i} ad={ad} campaignId={campaign.id} budget={budget} />
              ))}
              {campaign.type === 'video' && template.ads.map((ad, i) => (
                <VideoAdPreview key={i} ad={ad} campaignId={campaign.id} budget={budget} />
              ))}
              {campaign.type === 'shopping' && template.ads.map((ad, i) => (
                <ShoppingAdPreview key={i} ad={ad} campaignId={campaign.id} />
              ))}
            </div>
          </div>
        );
      })}

      {filteredCampaigns.length === 0 && (
        <div className="empty-state">
          <div className="empty-icon">📋</div>
          <h3>No campaigns found</h3>
          <p>Register a campaign first to see demo ads</p>
          <Link to="/record" className="btn btn-primary" style={{ marginTop: '1rem' }}>
            + Register Campaign
          </Link>
        </div>
      )}
    </div>
  );
}
