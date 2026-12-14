# nginx
serves as a reverse proxy for all the [other services](../)

### url
https://services.helium.imput.net/*

specific services that fall directly under nginx:
- https://services.helium.imput.net/dict/
- http://heliumconnectivitycheck.com/connectivitycheck

the connectivity check domain must stay plain HTTP and cannot have hsts
which is why it has a domain of its own

### privacy policy
this service does not log, track or store any personal information of any kind.
