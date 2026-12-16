<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>SCRS API Documentation</title>
    <link
        rel="stylesheet"
        href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui.css"
        integrity="sha384-wxLW6kwyHktdDGr6Pv1zgm/VGJh99lfUbzSn6HNHBENZlCN7W602k9VkGdxuFvPn"
        crossorigin="anonymous"
    >
</head>
<body>
    <p>
        After a successful login in Swagger, this page automatically uses the bearer token for subsequent API requests.
        The token is kept in memory only and is cleared on logout or page reload.
    </p>
    <div id="swagger-ui"></div>
    <script
        src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"
        integrity="sha384-wmyclcVGX/WhUkdkATwhaK1X1JtiNrr2EoYJ+diV3vj4v6OC5yCeSu+yW13SYJep"
        crossorigin="anonymous"
    ></script>
    <script>
        let bearerToken = null;
        const apiPath = new URL('/api/v1/', window.location.origin).pathname;

        window.ui = SwaggerUIBundle({
            url: '/api/v1/openapi.yaml',
            dom_id: '#swagger-ui',
            deepLinking: true,
            persistAuthorization: false,
            requestInterceptor: function (request) {
                const url = new URL(request.url, window.location.href);
                const isAuthenticationRequest = url.pathname.endsWith('/auth/login')
                    || url.pathname.endsWith('/auth/register');
                request.headers = request.headers || {};

                if (
                    bearerToken
                    && url.origin === window.location.origin
                    && url.pathname.startsWith(apiPath)
                    && !isAuthenticationRequest
                    && !request.headers.Authorization
                ) {
                    request.headers.Authorization = `Bearer ${bearerToken}`;
                }

                return request;
            },
            responseInterceptor: function (response) {
                const url = new URL(response.url, window.location.href);
                const isLoginRequest = url.pathname === `${apiPath}auth/login`;
                const isLogoutRequest = url.pathname === `${apiPath}auth/logout`;

                if (isLoginRequest) {
                    bearerToken = null;

                    if (response.status === 200) {
                        let body = response.body;

                        if (typeof body === 'string') {
                            try {
                                body = JSON.parse(body);
                            } catch {
                                body = null;
                            }
                        }

                        if (typeof body?.data?.token === 'string') {
                            bearerToken = body.data.token;
                        }
                    }
                } else if (isLogoutRequest && response.status === 200) {
                    bearerToken = null;
                } else if (response.status === 401) {
                    bearerToken = null;
                }

                return response;
            },
        });
    </script>
</body>
</html>
