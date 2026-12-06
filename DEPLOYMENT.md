# Deployment

Hosted on [Render](https://render.com) on the free plan.

| Component | Render service | Type | URL |
| --- | --- | --- | --- |
| Booking SPA | `booking-web-spa` | Static site (publish `dist`) | https://booking-web-spa.onrender.com |

The SPA talks to the `project-hub` backend service (`booking-platform`).

## How deploys work

- Every push to `main` on `https://github.com/chetansachan/Booking-System` redeploys the static site automatically (`autoDeploy: yes`).
- The backend it depends on is deployed from `https://github.com/chetansachan/project-hub` (service `booking-platform`).
- Free static sites stay on the free plan indefinitely. The URL does not expire.

## Manual redeploy

```bash
git push origin main
```
