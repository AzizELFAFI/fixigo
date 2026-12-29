FROM maven:3.9.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml .
COPY src ./src
# Share downloads across services and retry interrupted transfers.
RUN --mount=type=cache,id=fixigo-maven,target=/root/.m2/repository,sharing=locked \
    for attempt in 1 2 3; do \
        mvn -B -ntp -U -Dmaven.test.skip=true clean package && exit 0; \
        [ "$attempt" -lt 3 ] || exit 1; \
        sleep 5; \
    done

FROM eclipse-temurin:17-jre-alpine
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
EXPOSE 8088
ENTRYPOINT ["java", "-jar", "app.jar"]
